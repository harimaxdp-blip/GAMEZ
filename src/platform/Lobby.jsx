import { useState } from 'react';
import { gameIcon } from './gameIcons.js';
import { ArrowLeft, Play, Crown, Users, Copy, Check, Wifi, Smartphone, DoorOpen, Link2, Info } from 'lucide-react';
import { localSublabel } from './registry.js';
import InvitePanel from './InvitePanel.jsx';
import VoiceChat from '../shared/voice/VoiceChat.jsx';

// Lobby for EVERY game — exactly two clear options, same words as the cards:
//   Local Multiplayer  (same-device / vs bot, starts now, no room)
//   Online Multiplayer (host a room + invite friends, or join with a code)
// In a room, Start + Leave live in a fixed bottom bar that is always
// visible (above the safe-area / mobile bottom nav); page content has
// bottom padding so nothing hides behind it.
// Bot/local games: the online room, invite link, member list and voice are
// real; gameplay itself is bot/same-device until online sync is built
// (said clearly, never faked).
export default function Lobby({ game, user, room, busy, onBack, onPlayNow, onHost, onJoinCode, onStartOnline, onLeaveRoom }) {
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const Icon = gameIcon(game);
  const isHost = room && room.host === user.uid;
  const inviteUrl = room ? `${window.location.origin}${window.location.pathname}#join/${room.id}` : '';

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(inviteUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ }
  };

  const startLabel = game.mode === 'online'
    ? (isHost ? 'Start Online Match' : 'Go to Online Match')
    : 'Start Local Multiplayer';
  const startAction = game.mode === 'online' ? onStartOnline : onPlayNow;

  return (
    <div className="gz-lobby" style={{ '--c': game.color }}>
      <div className="gz-lobby-bg" style={{ backgroundImage: `url('${game.bg}')` }} />
      <div className="gz-lobby-shade" />
      <div className={`gz-lobby-inner${room ? ' has-bar' : ''}`}>
        <button type="button" className="gz-btn ghost small" data-sound="back" onClick={onBack}>
          <ArrowLeft size={16} /> Games list
        </button>

        <header className="gz-lobby-head">
          <span className="gz-lobby-icon" aria-hidden="true"><Icon size={34} /></span>
          <div>
            <h1>{game.name}</h1>
            <p>{game.info}</p>
            <span className="gz-card-tags">
              <span><Users size={13} /> {game.players} players</span>
            </span>
          </div>
        </header>

        {!room ? (
          <div className="gz-mode-panels">
            <section className="gz-mode-panel local" aria-label="Local Multiplayer">
              <h2><Smartphone size={20} /> Local Multiplayer</h2>
              <p>{game.mode === 'bot'
                ? 'Play right now on this device — vs bot, or pass-and-play with friends beside you.'
                : 'Play right now on this device — pass-and-play with friends beside you.'}</p>
              <button type="button" className="gz-btn play big gz-mode-btn" data-sound="select" onClick={onPlayNow}>
                <span className="gz-mode-title"><Play size={20} /> Start Local Multiplayer</span>
                <small>{localSublabel(game)}</small>
              </button>
            </section>

            <section className="gz-mode-panel online" aria-label="Online Multiplayer">
              <h2><Wifi size={20} /> Online Multiplayer</h2>
              <p>Host a room and invite friends with a link or code — or join a friend's room.</p>
              <button type="button" className="gz-btn host big gz-mode-btn" data-sound="select" disabled={!!busy} onClick={onHost}>
                <span className="gz-mode-title"><Crown size={20} /> {busy ? 'Creating room…' : 'Host Online Room'}</span>
                <small>invite friends + voice chat</small>
              </button>
              <form className="gz-join" onSubmit={(e) => { e.preventDefault(); if (code.trim()) onJoinCode(code.trim().toUpperCase()); }}>
                <input value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="Room code" aria-label="Room code" autoComplete="off" />
                <button type="submit" className="gz-btn ghost"><DoorOpen size={16} /> Join Room</button>
              </form>
              {game.mode !== 'online' && (
                <p className="gz-note"><Info size={15} /> Room, invite link, friends list and voice chat are live.
                  Online gameplay sync for {game.name} is not built yet — after hosting, play is {localSublabel(game)} for now.</p>
              )}
            </section>
          </div>
        ) : (
          <div className="gz-lobby-room">
            <div className="gz-room-code">
              <span>ROOM CODE</span>
              <b>{room.id}</b>
              <button type="button" className="gz-btn ghost small" onClick={copyLink}>
                {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied!' : 'Copy invite link'}
              </button>
            </div>
            <p className="gz-invite-url"><Link2 size={14} /> {inviteUrl}</p>

            <h3><Users size={17} /> Players in room ({room.members.length}/{room.size})</h3>
            <ul className="gz-members">
              {room.members.map((m) => (
                <li key={m.uid}>
                  {m.photo
                    ? <img src={m.photo} alt="" referrerPolicy="no-referrer" draggable={false} />
                    : <span className="gz-member-ava">{(m.name || 'P')[0]}</span>}
                  <b>{m.name}{m.uid === user.uid ? ' (you)' : ''}</b>
                  {room.host === m.uid && <span className="gz-host-tag"><Crown size={13} /> Host</span>}
                </li>
              ))}
            </ul>

            <InvitePanel user={user} roomId={room.id} gameId={game.id} gameName={game.name} />
            <VoiceChat roomId={room.id} user={user} />

            {game.mode !== 'online' && (
              <p className="gz-note"><Info size={15} /> Friends in this room can chat/talk here; each device plays its own
                {game.mode === 'bot' ? ' bot' : ''} game until online sync is built for {game.name}.</p>
            )}
          </div>
        )}
      </div>

      {room && (
        <div className="gz-lobby-bar">
          <button type="button" className="gz-btn ghost gz-lobby-leave" data-sound="back" onClick={onLeaveRoom}>
            <DoorOpen size={17} /> Leave
          </button>
          <button type="button" className="gz-btn play big gz-lobby-start" data-sound="select" onClick={startAction}>
            <Play size={20} /> {startLabel}
          </button>
        </div>
      )}
    </div>
  );
}
