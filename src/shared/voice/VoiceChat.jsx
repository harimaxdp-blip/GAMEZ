import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, LoaderCircle, PhoneOff } from 'lucide-react';
import { createVoiceSession, VOICE_MAX_PEERS } from './voice.js';
import { audio } from '../audio.js';

/**
 * VoiceChat — real WebRTC mic voice for a room (see voice.js for the
 * signaling design + limits: mesh <=6, STUN only/no TURN, HTTPS+mic
 * permission required).
 *
 * Props: { roomId, user, compact }
 *   compact = small floating dock for in-match use (never blocks the game).
 * One round mic button, four clear states:
 *   not joined = Mic + "Join voice"   (tap joins)
 *   joined     = green Mic + "Live"   (tap mutes; pulsing ring = speaking)
 *   muted      = red MicOff + "Muted" (tap unmutes)
 *   joining    = spinner + "Joining"
 * Joining is always an explicit tap (mic permission + autoplay rules);
 * leaving/unmounting stops the mic tracks and removes the peer doc.
 */
export default function VoiceChat({ roomId, user, compact = false }) {
  const [state, setState] = useState({ status: 'idle', muted: false, error: null, peers: [] });
  const sessionRef = useRef(null);

  useEffect(() => {
    if (!roomId || !user?.uid) return undefined;
    const session = createVoiceSession({ roomId, user, onState: setState });
    sessionRef.current = session;
    return () => { session.destroy(); sessionRef.current = null; };
  }, [roomId, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!roomId || !user?.uid) return null;
  const s = sessionRef.current;
  const joined = state.status === 'joined';
  const joining = state.status === 'joining';
  const self = state.peers.find((p) => p.self);
  const speaking = joined && !state.muted && !!self?.speaking;

  const join = () => { audio.unlock(); audio.join(); void s?.join(); };
  const leave = () => { audio.leave(); void s?.leave(); };
  const toggleMute = () => { audio.uiClick(); s?.toggleMuted(); };

  const micState = joining ? 'joining' : !joined ? 'off' : state.muted ? 'muted' : 'live';
  const micLabel = joining ? 'Joining'
    : !joined ? (state.status === 'error' ? 'Retry voice' : 'Join voice')
    : state.muted ? 'Muted' : 'Live';

  return (
    <section
      className={`voice-panel arena-panel${compact ? ' voice-dock' : ''}`}
      aria-label="Voice chat"
    >
      <div className="voice-main">
        <button
          type="button"
          className={`voice-mic ${micState}${speaking ? ' speaking' : ''}`}
          disabled={joining}
          aria-pressed={joined ? !state.muted : undefined}
          aria-label={!joined ? 'Join voice chat' : state.muted ? 'Unmute microphone' : 'Mute microphone'}
          onClick={!joined ? join : toggleMute}
        >
          {joining
            ? <LoaderCircle size={24} className="voice-spin" />
            : joined && state.muted
              ? <MicOff size={24} />
              : <Mic size={24} />}
        </button>
        <span className="voice-label">
          <b className={`voice-state ${micState}`}>{micLabel}</b>
          <small>
            {joined
              ? `${state.peers.length}/${VOICE_MAX_PEERS} in voice${state.muted ? ' — tap mic to unmute' : ''}`
              : `Voice chat — up to ${VOICE_MAX_PEERS} players`}
          </small>
        </span>
        {joined && (
          <button type="button" className="voice-leave" aria-label="Leave voice chat" title="Leave voice" onClick={leave}>
            <PhoneOff size={18} />
          </button>
        )}
      </div>

      {state.error && (
        <p className="voice-error" role="alert">{state.error.message}</p>
      )}

      {joined && state.peers.length > 0 && (
        <div className="voice-peers">
          {state.peers.map((p) => {
            const peerState = p.muted ? 'muted' : p.speaking ? 'speaking' : (p.connected || p.self) ? 'live' : 'connecting';
            return (
              <span
                key={p.uid}
                className={`voice-peer ${peerState}`}
                title={p.self ? 'You' : p.connected ? 'Connected' : 'Connecting'}
              >
                {p.photo
                  ? <img src={p.photo} alt="" referrerPolicy="no-referrer" draggable={false} />
                  : <span className="av">{(p.name || 'P')[0]}</span>}
                <span className="voice-peer-name">{p.name}{p.self ? ' (you)' : ''}</span>
                {peerState === 'muted'
                  ? <MicOff size={14} aria-label="muted" />
                  : peerState === 'connecting'
                    ? <LoaderCircle size={14} className="voice-spin" aria-label="connecting" />
                    : <Mic size={14} aria-label={peerState} />}
              </span>
            );
          })}
          {state.peers.length <= 1 && !compact && (
            <span className="voice-note">Nobody else in voice yet — friends tap "Join voice" in this room.</span>
          )}
        </div>
      )}
      {!joined && !state.error && !compact && (
        <span className="voice-note">Real mic voice with your party. Browser will ask for microphone permission.</span>
      )}
    </section>
  );
}
