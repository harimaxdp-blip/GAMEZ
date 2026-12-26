import { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../shared/firebase.js';
import { sendInvite, isOnline, fail } from '../shared/party.js';
import { audio } from '../shared/audio.js';
import { Users, Link2, Copy, Check, Search, UserPlus } from 'lucide-react';

/**
 * InvitePanel — share a room three ways:
 *   1. big room code (tap to copy)
 *   2. copy link  ->  <origin><path>#join/CODE  (App.jsx handles the
 *      hash route: signed-in players auto-join that room)
 *   3. friends list -> party.js sendInvite (the `invites` collection
 *      App.jsx actually listens to; invites.js sendGameInvite writes
 *      `gameInvites`, which nothing reads, so it is NOT used here)
 *
 * Props: { user, roomId, gameId, gameName, onInviteSent, compact }
 */
export function inviteLink(roomId) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#join/${roomId}`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API needs a secure context; fall back to execCommand.
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch { return false; }
  }
}

export default function InvitePanel({ user, roomId, gameId, gameName, onInviteSent, compact = false }) {
  const [friends, setFriends] = useState([]);
  const [sent, setSent] = useState({});
  const [sending, setSending] = useState('');
  const [toast, setToast] = useState(null); // { text, error }
  const [query, setQuery] = useState('');
  const toastTimer = useRef(null);

  const showToast = (text, error = false) => {
    setToast({ text, error });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Friends = users/{uid}/friends ids, each user doc read individually
  // (same pattern as Social.jsx; never the whole users collection).
  useEffect(() => {
    if (!user?.uid) return undefined;
    let ids = [];
    let people = {};
    const rebuild = () => setFriends(
      ids.map((id) => people[id]).filter(Boolean)
        .sort((a, b) => isOnline(b) - isOnline(a) || (a.name || '').localeCompare(b.name || '')),
    );
    const unsubs = [
      onSnapshot(collection(db, 'users', user.uid, 'friends'), (snap) => {
        ids = snap.docs.map((d) => d.id);
        rebuild();
        ids.forEach((id) => {
          if (people[id]) return;
          people[id] = { id, name: 'Player' };
          unsubs.push(onSnapshot(doc(db, 'users', id), (d) => {
            people = { ...people, [id]: { ...d.data(), id } };
            rebuild();
          }, fail));
        });
      }, fail),
    ];
    return () => unsubs.forEach((u) => { try { u(); } catch { /* noop */ } });
  }, [user?.uid]);

  if (!roomId) return null;

  const copy = async (text, label) => {
    audio.unlock();
    if (await copyText(text)) { audio.coin(); showToast(`${label} copied! Share it with your friends.`); }
    else { audio.error(); showToast(`Copy failed — long-press to copy: ${text}`, true); }
  };

  const invite = async (friend) => {
    if (!user?.uid || sending) return;
    setSending(friend.id);
    try {
      await sendInvite(user, friend.id, roomId, gameId, !!friend.playing);
      setSent((p) => ({ ...p, [friend.id]: true }));
      audio.success();
      showToast(`Invite sent to ${friend.name || 'friend'}.`);
      onInviteSent?.(friend);
    } catch (e) {
      audio.error();
      showToast('Invite failed — try again.', true);
      fail(e);
    } finally {
      setSending('');
    }
  };

  return (
    <section className="invite-panel arena-panel" aria-label={`Invite friends${gameName ? ` to ${gameName}` : ''}`}>
      <div className="voice-head">
        <b className="invite-title"><Users size={18} /> Invite friends{gameName ? ` — ${gameName}` : ''}</b>
        <span className="hud-chip gold">Room code</span>
      </div>

      <button
        type="button"
        className="invite-code"
        data-sound="select"
        title="Tap to copy the room code"
        onClick={() => copy(roomId, 'Room code')}
      >
        {roomId}
      </button>

      <div className="invite-actions">
        <button type="button" className="arena-btn" onClick={() => copy(inviteLink(roomId), 'Invite link')}>
          <Link2 size={16} /> Copy invite link
        </button>
        <button type="button" className="arena-btn ghost" onClick={() => copy(roomId, 'Room code')}>
          <Copy size={16} /> Copy code
        </button>
      </div>

      {!compact && (
        friends.length === 0 ? (
          <p className="voice-note">
            Friends யாரும் இல்லை. முதல்ல Friends-ல add பண்ணுங்க, இல்ல link/code share பண்ணுங்க.
          </p>
        ) : (
          <>
          <label className="invite-search">
            <Search size={16} aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search friends" aria-label="Search friends" autoComplete="off" />
          </label>
          <div className="invite-friends" role="list" aria-label="Friends">
            {friends.filter((f) => (f.name || '').toLowerCase().includes(query.trim().toLowerCase())).map((f) => {
              const online = isOnline(f);
              return (
                <div key={f.id} className="invite-row">
                  {f.photo
                    ? <img src={f.photo} alt="" referrerPolicy="no-referrer" draggable={false} />
                    : <span className="av">{(f.name || 'P')[0]}</span>}
                  <span className="who">
                    <b>{f.name || 'Player'}</b>
                    <small>
                      <span className={`dot${online ? (f.playing ? ' busy' : ' on') : ''}`} />
                      {online ? (f.playing ? 'In a match — silent invite' : 'Online') : 'Offline'}
                    </small>
                  </span>
                  <button
                    type="button"
                    className={sent[f.id] ? 'arena-btn ghost' : 'arena-btn'}
                    disabled={sending === f.id}
                    onClick={() => invite(f)}
                  >
                    {sending === f.id ? 'Sending…' : sent[f.id] ? <><Check size={15} /> Invited — again?</> : <><UserPlus size={15} /> Invite</>}
                  </button>
                </div>
              );
            })}
            {friends.every((f) => !(f.name || '').toLowerCase().includes(query.trim().toLowerCase())) && (
              <p className="voice-note">No friend matches "{query}".</p>
            )}
          </div>
          </>
        )
      )}

      {toast && (
        <div className={`arena-toast${toast.error ? ' error' : ''}`} role="status">{toast.text}</div>
      )}
    </section>
  );
}
