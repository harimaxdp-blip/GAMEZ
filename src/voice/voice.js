// ============================================================
// GAMEZ voice chat — real WebRTC microphone mesh, Firestore signaling.
//
// Signaling layout (no extra server):
//   voiceRooms/{roomId}/peers/{uid}
//     { uid, name, photo, muted, joinedAt, heartbeat }
//   voiceRooms/{roomId}/signals/{autoId}
//     { from, to, type: 'offer'|'answer'|'ice', sdp?, candidate?, at }
//   A signal doc is deleted by its receiver once handled.
//
// Mesh rules:
//   * Max 6 people (5 peer connections each). Joining a full room
//     fails with code 'room-full' — it never silently half-joins.
//   * Deterministic initiator: the lexicographically SMALLER uid
//     creates the offer. This avoids offer glare when two people
//     join at the same moment.
//   * Speaking indicator: WebAudio AnalyserNode RMS on the local
//     mic stream and on every remote stream.
//
// Limits (honest):
//   * STUN only (Google public STUN), NO TURN server. Players behind
//     symmetric NAT / strict corporate firewalls may fail to connect
//     to each other; the peer then shows as "connecting…" / drops.
//     Add a TURN server to ICE_SERVERS to fix that class of failure.
//   * Mesh = upload bandwidth grows with every peer; fine for <=6
//     voice-only, not for video or big rooms (use an SFU for that).
//   * Mic needs HTTPS (or localhost) + user permission. Denial is
//     surfaced as code 'permission-denied', never faked.
//   * Firestore rules must allow voiceRooms (see firestore.rules);
//     otherwise join fails with 'signaling-denied'.
// ============================================================
import {
  collection, doc, setDoc, deleteDoc, addDoc, onSnapshot,
  query, where, getDocs,
} from 'firebase/firestore';
import { db } from '../firebase.js';

export const VOICE_MAX_PEERS = 6;
const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  // Add TURN here for strict-NAT players, e.g.
  // { urls: 'turn:your-turn-host:3478', username: '…', credential: '…' },
];
const STALE_MS = 45000;      // peer heartbeat older than this = gone
const HEARTBEAT_MS = 15000;
const SPEAK_RMS = 0.045;     // analyser RMS threshold for "speaking"

const peersCol = (roomId) => collection(db, 'voiceRooms', roomId, 'peers');
const peerDoc = (roomId, uid) => doc(db, 'voiceRooms', roomId, 'peers', uid);
const signalsCol = (roomId) => collection(db, 'voiceRooms', roomId, 'signals');

function voiceError(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

/**
 * createVoiceSession({ roomId, user, onState })
 *   user: { uid, name, photo }
 *   onState(state) called on every change:
 *     { status: 'idle'|'joining'|'joined'|'error', muted, error,
 *       peers: [{ uid, name, photo, muted, speaking, connected, self }] }
 * Returns { join, leave, setMuted, toggleMuted, destroy, getState }.
 */
export function createVoiceSession({ roomId, user, onState }) {
  let status = 'idle';           // idle | joining | joined | error
  let error = null;              // { code, message } | null
  let muted = false;
  let localStream = null;
  let audioCtx = null;
  let destroyed = false;
  let heartbeatTimer = null;
  let speakTimer = null;
  const unsubs = [];
  // uid -> { pc, stream, audioEl, analyser, info, speaking, connected, pendingIce: [] }
  const remotes = new Map();
  let peerInfos = new Map();     // uid -> peer doc data (from Firestore)
  let localSpeaking = false;
  let localAnalyser = null;

  const emit = () => {
    if (destroyed) return;
    const peers = [];
    if (status === 'joined' || status === 'joining') {
      peers.push({
        uid: user.uid, name: user.name || 'You', photo: user.photo || '',
        muted, speaking: !muted && localSpeaking, connected: true, self: true,
      });
    }
    for (const [uid, info] of peerInfos) {
      if (uid === user.uid) continue;
      const r = remotes.get(uid);
      peers.push({
        uid, name: info.name || 'Player', photo: info.photo || '',
        muted: !!info.muted, speaking: !!r?.speaking,
        connected: !!r?.connected, self: false,
      });
    }
    peers.sort((a, b) => (b.self - a.self) || a.name.localeCompare(b.name));
    onState?.({ status, muted, error, peers, roomId });
  };

  const setError = (code, message) => { error = { code, message }; status = 'error'; emit(); };

  // ---------- speaking detection ----------
  function analyserFor(stream) {
    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
      const src = audioCtx.createMediaStreamSource(stream);
      const an = audioCtx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      return an;
    } catch { return null; }
  }
  function rms(an) {
    if (!an) return 0;
    const buf = new Uint8Array(an.fftSize);
    an.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / buf.length);
  }
  function startSpeakLoop() {
    stopSpeakLoop();
    speakTimer = setInterval(() => {
      let changed = false;
      const ls = rms(localAnalyser) > SPEAK_RMS;
      if (ls !== localSpeaking) { localSpeaking = ls; changed = true; }
      for (const r of remotes.values()) {
        const s = rms(r.analyser) > SPEAK_RMS;
        if (s !== r.speaking) { r.speaking = s; changed = true; }
      }
      if (changed) emit();
    }, 180);
  }
  function stopSpeakLoop() { if (speakTimer) clearInterval(speakTimer); speakTimer = null; }

  // ---------- signaling ----------
  const sendSignal = (to, data) =>
    addDoc(signalsCol(roomId), { from: user.uid, to, at: Date.now(), ...data })
      .catch((e) => console.warn('[voice] signal failed', e));

  function ensureRemote(uid) {
    let r = remotes.get(uid);
    if (r) return r;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    r = { pc, stream: null, audioEl: null, analyser: null, speaking: false, connected: false, pendingIce: [] };
    remotes.set(uid, r);
    if (localStream) localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
    pc.onicecandidate = (e) => {
      if (e.candidate) void sendSignal(uid, { type: 'ice', candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      r.stream = e.streams[0] || new MediaStream([e.track]);
      if (!r.audioEl) {
        r.audioEl = new Audio();
        r.audioEl.autoplay = true;
        r.audioEl.playsInline = true;
      }
      r.audioEl.srcObject = r.stream;
      void r.audioEl.play().catch(() => { /* user gesture may be needed; join click covers it */ });
      r.analyser = analyserFor(r.stream);
      emit();
    };
    pc.onconnectionstatechange = () => {
      r.connected = pc.connectionState === 'connected';
      if (['failed', 'closed'].includes(pc.connectionState)) r.speaking = false;
      emit();
    };
    return r;
  }

  async function offerTo(uid) {
    const r = ensureRemote(uid);
    if (r.pc.signalingState !== 'stable') return;
    const offer = await r.pc.createOffer();
    await r.pc.setLocalDescription(offer);
    await sendSignal(uid, { type: 'offer', sdp: { type: offer.type, sdp: offer.sdp } });
  }

  async function handleSignal(sig) {
    const { from, type } = sig;
    if (!from || from === user.uid) return;
    const r = ensureRemote(from);
    try {
      if (type === 'offer') {
        // Glare guard: if we also offered (shouldn't happen with the
        // smaller-uid rule), the larger uid yields and answers.
        if (r.pc.signalingState !== 'stable' && user.uid < from) return;
        await r.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        for (const c of r.pendingIce.splice(0)) await r.pc.addIceCandidate(c).catch(() => {});
        const answer = await r.pc.createAnswer();
        await r.pc.setLocalDescription(answer);
        await sendSignal(from, { type: 'answer', sdp: { type: answer.type, sdp: answer.sdp } });
      } else if (type === 'answer') {
        if (r.pc.signalingState === 'have-local-offer') {
          await r.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
          for (const c of r.pendingIce.splice(0)) await r.pc.addIceCandidate(c).catch(() => {});
        }
      } else if (type === 'ice' && sig.candidate) {
        const cand = new RTCIceCandidate(sig.candidate);
        if (r.pc.remoteDescription) await r.pc.addIceCandidate(cand).catch(() => {});
        else r.pendingIce.push(cand);
      }
    } catch (e) {
      console.warn('[voice] signal handling failed', type, e);
    }
  }

  function dropRemote(uid) {
    const r = remotes.get(uid);
    if (!r) return;
    try { r.pc.onicecandidate = null; r.pc.ontrack = null; r.pc.close(); } catch { /* already closed */ }
    if (r.audioEl) { r.audioEl.srcObject = null; r.audioEl = null; }
    remotes.delete(uid);
  }

  // ---------- join / leave ----------
  async function join() {
    if (destroyed || status === 'joined' || status === 'joining') return;
    if (!roomId || !user?.uid) { setError('no-room', 'Voice needs a room and a signed-in player.'); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      setError('unsupported', 'Voice chat is not supported in this browser. Use a recent Chrome/Edge/Safari over HTTPS.');
      return;
    }
    status = 'joining'; error = null; emit();
    try {
      // Capacity check BEFORE asking for the mic.
      const existing = await getDocs(peersCol(roomId));
      const live = existing.docs.filter((d) => d.id !== user.uid
        && Date.now() - (d.data().heartbeat || 0) < STALE_MS);
      if (live.length >= VOICE_MAX_PEERS) {
        setError('room-full', `Voice room is full (${VOICE_MAX_PEERS} players max).`);
        return;
      }
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
      } catch (e) {
        if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') {
          setError('permission-denied', 'Microphone permission denied. Allow mic access in the browser site settings, then tap Join voice again.');
        } else if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') {
          setError('no-mic', 'No microphone found on this device.');
        } else {
          setError('mic-error', `Could not start the microphone (${e?.name || 'unknown error'}).`);
        }
        return;
      }
      localStream.getAudioTracks().forEach((t) => { t.enabled = !muted; });
      localAnalyser = analyserFor(localStream);

      await setDoc(peerDoc(roomId, user.uid), {
        uid: user.uid, name: user.name || 'Player', photo: user.photo || '',
        muted, joinedAt: Date.now(), heartbeat: Date.now(),
      });
      status = 'joined';

      // Watch the peer list: connect to newcomers, drop leavers.
      unsubs.push(onSnapshot(peersCol(roomId), (snap) => {
        const now = Date.now();
        const next = new Map();
        snap.docs.forEach((d) => {
          const data = d.data();
          if (d.id === user.uid || now - (data.heartbeat || 0) < STALE_MS) next.set(d.id, data);
          else deleteDoc(d.ref).catch(() => {}); // prune crashed/stale peers
        });
        peerInfos = next;
        for (const uid of next.keys()) {
          if (uid === user.uid) continue;
          if (!remotes.has(uid) && user.uid < uid) {
            void offerTo(uid).catch((e) => console.warn('[voice] offer failed', e));
          } else if (!remotes.has(uid)) {
            ensureRemote(uid); // larger uid waits for the other's offer
          }
        }
        for (const uid of [...remotes.keys()]) if (!next.has(uid)) dropRemote(uid);
        emit();
      }, (e) => {
        if (e?.code === 'permission-denied') {
          setError('signaling-denied', 'Firestore rules block voiceRooms. Publish the updated firestore.rules, then rejoin.');
        } else console.warn('[voice] peers watch failed', e);
      }));

      // Signals addressed to me; delete each after handling.
      unsubs.push(onSnapshot(
        query(signalsCol(roomId), where('to', '==', user.uid)),
        (snap) => {
          snap.docChanges().forEach((ch) => {
            if (ch.type !== 'added') return;
            const data = ch.doc.data();
            if (Date.now() - (data.at || 0) < 60000) void handleSignal(data);
            deleteDoc(ch.doc.ref).catch(() => {});
          });
        },
        (e) => console.warn('[voice] signals watch failed', e),
      ));

      heartbeatTimer = setInterval(() => {
        setDoc(peerDoc(roomId, user.uid), { heartbeat: Date.now(), muted }, { merge: true })
          .catch(() => {});
      }, HEARTBEAT_MS);
      startSpeakLoop();
      emit();
    } catch (e) {
      stopTracks();
      if (e?.code === 'permission-denied') {
        setError('signaling-denied', 'Firestore rules block voiceRooms. Publish the updated firestore.rules, then rejoin.');
      } else {
        setError('join-failed', `Voice join failed: ${e?.message || e}`);
      }
    }
  }

  function stopTracks() {
    localStream?.getTracks().forEach((t) => t.stop());
    localStream = null;
    localAnalyser = null;
    localSpeaking = false;
  }

  async function leave() {
    if (status === 'idle') return;
    status = 'idle'; error = null;
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    stopSpeakLoop();
    while (unsubs.length) { try { unsubs.pop()(); } catch { /* noop */ } }
    for (const uid of [...remotes.keys()]) dropRemote(uid);
    peerInfos = new Map();
    stopTracks();
    // Best-effort: remove my peer doc + any signals I sent that are
    // still sitting unread, so the room is clean for the next join.
    try {
      await deleteDoc(peerDoc(roomId, user.uid));
      const mine = await getDocs(query(signalsCol(roomId), where('from', '==', user.uid)));
      await Promise.all(mine.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    } catch { /* room may already be gone / rules — cleanup is best-effort */ }
    emit();
  }

  function setMuted(m) {
    muted = !!m;
    localStream?.getAudioTracks().forEach((t) => { t.enabled = !muted; });
    if (status === 'joined') {
      setDoc(peerDoc(roomId, user.uid), { muted, heartbeat: Date.now() }, { merge: true }).catch(() => {});
    }
    emit();
    return muted;
  }

  function destroy() {
    destroyed = true;
    void leave();
    if (audioCtx) { void audioCtx.close().catch(() => {}); audioCtx = null; }
  }

  emit();
  return {
    join, leave, setMuted, destroy,
    toggleMuted: () => setMuted(!muted),
    getState: () => ({ status, muted, error }),
  };
}

export { voiceError };
