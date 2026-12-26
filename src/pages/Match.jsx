import { useEffect, useRef, useState } from 'react';
import { CrocodileScene } from '../games/croc/CrocodileScene.js';
import { audio } from '../shared/audio.js';
import { GAMES } from '../games/registry.js';
import * as party from '../party.js';
import VoiceChat from '../voice/VoiceChat.jsx';
import './Match.css';
import WinCelebration from '../shared/WinCelebration.jsx';

function Icon({ name, size = 16 }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };

  switch (name) {
    case 'back':
      return (
        <svg {...props}>
          <path d="M19 12H5" />
          <path d="m12 19-7-7 7-7" />
        </svg>
      );
    case 'invite':
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M19 8v6" />
          <path d="M22 11h-6" />
        </svg>
      );
    case 'users':
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'hash':
      return (
        <svg {...props}>
          <line x1="4" y1="9" x2="20" y2="9" />
          <line x1="4" y1="15" x2="20" y2="15" />
          <line x1="10" y1="3" x2="8" y2="21" />
          <line x1="16" y1="3" x2="14" y2="21" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...props}>
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </svg>
      );
    case 'play':
      return (
        <svg {...props} fill="currentColor" stroke="none">
          <polygon points="6 4 20 12 6 20 6 4" />
        </svg>
      );
    case 'replay':
      return (
        <svg {...props}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      );
    case 'crown':
      return (
        <svg {...props} fill="currentColor" stroke="none">
          <path d="M3 18h18l-1.5-9-4.5 4L12 6l-3 7-4.5-4L3 18z" />
        </svg>
      );
    case 'check':
      return (
        <svg {...props}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    case 'heart':
      return (
        <svg {...props} fill="currentColor" stroke="none">
          <path d="M12 21s-7.5-4.35-9.5-9.1C.8 7.6 3.5 4 7.2 4c2.1 0 3.7 1.2 4.8 2.8C13.1 5.2 14.7 4 16.8 4 20.5 4 23.2 7.6 21.5 11.9 19.5 16.65 12 21 12 21z" />
        </svg>
      );
    case 'trophy':
      return (
        <svg {...props}>
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M4 22h16" />
          <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
          <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      );
    case 'zap':
      return (
        <svg {...props} fill="currentColor" stroke="none">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    case 'rock':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="7" />
          <path d="m9 10 2-2 4 1 1 4-3 3-4-2z" />
        </svg>
      );
    case 'paper':
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      );
    case 'scissors':
      return (
        <svg {...props}>
          <circle cx="6" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <line x1="20" y1="4" x2="8.12" y2="15.88" />
          <line x1="14.47" y1="14.48" x2="20" y2="20" />
          <line x1="8.12" y1="8.12" x2="12" y2="12" />
        </svg>
      );
    case 'muted':
      return (
        <svg {...props}>
          <path d="M11 5 6 9H2v6h4l5 4V5z" />
          <path d="m23 9-6 6" />
          <path d="m17 9 6 6" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <path d="M11 5 6 9H2v6h4l5 4V5z" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </svg>
      );
  }
}

function Croc({ state, onPress, optimistic }) {
  const host = useRef(null), scene = useRef(null), press = useRef(onPress);
  const preview = useRef(null);
  const predicted = useRef(null);
  const biteTimer = useRef(null);
  const [unavailable, setUnavailable] = useState(false);

  press.current = onPress;
  preview.current = () => {
    audio.unlock();
    audio.playSuspense();
  };

  useEffect(() => {
    try {
      scene.current = new CrocodileScene(host.current, {
        onPress: (i) => press.current(i),
        onPressStart: () => preview.current?.(),
        onHover: () => {},
      });
    } catch {
      setUnavailable(true);
    }
    return () => {
      clearTimeout(biteTimer.current);
      scene.current?.dispose();
    };
  }, []);

  useEffect(() => {
    const sc = scene.current;
    if (!sc) return;
    const signature = (value) => JSON.stringify({
      bite: value.evt?.bite,
      tooth: value.evt?.tooth,
      turn: value.turn,
      lives: value.lives,
      pressed: value.pressed,
    });
    if (optimistic && state.evt) predicted.current = signature(state);
    if (!optimistic && state.evt && predicted.current === signature(state)) {
      predicted.current = null;
      sc.setTeeth(state.teeth, state.pressed);
      return;
    }
    if (state.evt?.bite) {
      sc.bite(state.evt.tooth);
      audio.playChomp();
      clearTimeout(biteTimer.current);
      biteTimer.current = setTimeout(() => {
        sc.locked = false;
        sc.biteAt = 0;
        sc.setTeeth(state.teeth, []);
      }, 1600);
      return;
    }
    sc.setTeeth(state.teeth, state.pressed);
    if (state.evt) audio.playClick();
  }, [state.evt?.id, optimistic]);

  return unavailable ? (
    <div className="croc-view croc-unavailable">
      <div className="croc-fallback-teeth">
        {Array.from({ length: state.teeth }, (_, i) => (
          <button
            key={i}
            type="button"
            disabled={state.pressed.includes(i)}
            onClick={() => {
              preview.current?.();
              onPress(i);
            }}
          >
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  ) : (
    <div ref={host} className="croc-view" />
  );
}

export default function Match({ user, room, local, onInvite, onLeave }) {
  const [joinNotice, setJoinNotice] = useState('');
  const [muted, setMuted] = useState(false);
  const game = GAMES[room.gameId];
  const [optimistic, setOptimistic] = useState(null);
  const movePending = useRef(false);
  const memberSnapshot = useRef({
    roomId: room.id,
    ids: new Set(room.members.map((member) => member.uid)),
  });
  const joinNoticeTimer = useRef(null);

  const stateKey = (state) => state?.evt?.id ??
    `${state?.turn}:${state?.pressed?.join(',')}:${state?.lives?.join(',')}`;
  const s = optimistic && optimistic.baseKey === stateKey(room.state)
    ? optimistic.state
    : room.state;

  const need = Math.min(Math.max(room.size || game.max || 2, 2), 6);
  const isHost = local || room.host === user.uid;
  const mine = local || room.members[s?.turn]?.uid === user.uid;
  const lobby = room.status === 'lobby';
  const playersNeeded = Math.max(need - room.members.length, 0);

  useEffect(() => {
    if (optimistic && optimistic.baseKey !== stateKey(room.state)) {
      setOptimistic(null);
      movePending.current = false;
    }
  }, [room.state, optimistic]);

  useEffect(() => {
    const previous = memberSnapshot.current;
    const joined = !local && previous.roomId === room.id
      ? room.members.filter((member) => !previous.ids.has(member.uid))
      : [];
    memberSnapshot.current = {
      roomId: room.id,
      ids: new Set(room.members.map((member) => member.uid)),
    };

    if (joined.length) {
      const names = joined.map((member) => member.name || 'Player').join(', ');
      setJoinNotice(`${names} joined`);
      clearTimeout(joinNoticeTimer.current);
      joinNoticeTimer.current = setTimeout(() => setJoinNotice(''), 4000);
    }
  }, [room.id, room.members, local]);

  useEffect(() => () => clearTimeout(joinNoticeTimer.current), []);

  const toggleAudio = () => {
    const next = !muted;
    setMuted(next);
    audio.unlock();
    audio.setMuted?.(next);
  };

  const move = (i) => {
    if (!mine || (game.kind === 'croc' && movePending.current)) return;
    audio.unlock();
    const next = game.move(s, i);
    if (!next) return;
    if (local) {
      local.move(i);
      return;
    }
    if (game.kind === 'croc') {
      movePending.current = true;
      setOptimistic({ baseKey: stateKey(room.state), state: next });
      party.playMove(user, room, i).catch((error) => {
        movePending.current = false;
        setOptimistic(null);
        party.fail(error);
      });
      return;
    }
    party.playMove(user, room, i).catch(party.fail);
  };

  const startIcon = !isHost ? 'clock' : room.status === 'over' ? 'replay' : 'play';
  const startLabel = !isHost
    ? 'WAITING FOR HOST'
    : room.status === 'over'
      ? 'PLAY AGAIN'
      : 'START GAME';

  const start = (
    <button
      type="button"
      className="cta cyber-start-btn"
      disabled={!isHost || room.members.length < need}
      onClick={() => (local ? local.start() : party.startMatch(room.id).catch(party.fail))}
    >
      <Icon name={startIcon} size={15} />
      <span>{startLabel}</span>
    </button>
  );

  const colors = ['#ff3b6b', '#2ce6ff', '#28f57b', '#ffd60a', '#b15cff', '#ff8a00'];
  const live = room.status === 'playing';
  const crocLive = live && game.kind === 'croc';

  const roster = (
    <ul className={`cyber-squad seats-${need}`}>
      {room.members.map((member, i) => {
        if (live && !crocLive && s.turn !== i) return null;
        const isMemberHost = member.uid === room.host;
        return (
          <li
            key={live ? `t${i}` : member.uid}
            className={[
              'cyber-card',
              member.photo ? 'has-photo' : '',
              isMemberHost ? 'is-host' : '',
              live && s.turn === i ? 'is-turn' : '',
            ].filter(Boolean).join(' ')}
            style={{ '--p': colors[i % colors.length] }}
          >
            {member.photo ? (
              <img src={member.photo} alt={member.name || 'Player'} referrerPolicy="no-referrer" />
            ) : (
              <span className="cyber-avatar">{(member.name || 'P')[0]}</span>
            )}
            <div className="cyber-card-footer">
              <strong className="cyber-name">{member.name || 'PLAYER'}</strong>
              {lobby && (
                <span className={`cyber-role${isMemberHost ? ' host' : ''}`}>
                  <Icon name={isMemberHost ? 'crown' : 'check'} size={10} />
                  <span>{isMemberHost ? 'HOST' : 'READY'}</span>
                </span>
              )}
              {s?.lives && (
                <span className="cyber-hp">
                  <Icon name="heart" size={11} />
                  <span>{s.lives[i]}</span>
                </span>
              )}
              {s?.board && (
                <span className="cyber-hp">
                  {(room.gameId === 'xox' ? ['X', 'O'] : ['P1', 'P2'])[i]}
                </span>
              )}
            </div>
          </li>
        );
      })}

      {lobby && !local && Array.from({ length: playersNeeded }, (_, i) => (
        <li key={`open-${i}`} className="cyber-card open-seat">
          <button
            type="button"
            className="open-seat-btn"
            onClick={onInvite}
            aria-label="Invite friend"
          >
            <span className="open-plus"><Icon name="plus" size={24} /></span>
            <small>INVITE</small>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className={`match cyber-match${live ? ' live' : ''}${crocLive ? ' croc-full' : ''}${lobby ? ' match-lobby' : ''}`}
      style={{ '--p': colors[(live ? s.turn : 0) % colors.length] }}
    >
      {game.kind !== 'croc' && (
        <div className="cyber-arena-bg" aria-hidden="true">
          <picture className="arena-picture">
            <source media="(max-width: 768px) and (orientation: portrait)" srcSet="/arena-bg-mobile.png" />
            <img src="/arena-bg-pc.png" alt="" />
          </picture>
          <div className="arena-fx-beams" />
          <div className="arena-fx-vignette" />
        </div>
      )}

      <header className="cyber-header">
        <button type="button" className="cyber-leave" onClick={onLeave}>
          <Icon name="back" size={15} />
          <span>LEAVE</span>
        </button>

        <div className="cyber-brand">
          <h1>{game.name.toUpperCase()}</h1>
          <span className="cyber-badge">
            {lobby ? 'LOBBY' : room.status === 'over' ? 'END' : 'LIVE'}
          </span>
        </div>

        {local ? (
          <span className="cyber-spacer" />
        ) : (
          <button type="button" className="cyber-invite-top" onClick={onInvite}>
            <Icon name="invite" size={15} />
            <span>INVITE</span>
          </button>
        )}
      </header>

      {joinNotice && (
        <div className="cyber-toast" role="status" aria-live="polite">
          <Icon name="check" size={13} />
          <span>{joinNotice}</span>
        </div>
      )}

      {lobby ? (
        <main className="cyber-lobby-wrap">
          <section className="cyber-hud-frame">
            <div className="cyber-hud-bar">
              <div className="hud-pills">
                <span className="hud-room">
                  <Icon name="hash" size={12} />
                  <span>{room.id}</span>
                </span>
                <span className="hud-count">
                  <Icon name="users" size={13} />
                  <span>{room.members.length}/{need}</span>
                </span>
              </div>
              {!local && (
                <button type="button" className="hud-invite-btn" onClick={onInvite}>
                  <Icon name="invite" size={15} />
                  <span>INVITE</span>
                </button>
              )}
            </div>

            <div className="cyber-hud-body">
              {roster}
            </div>

            {!local && room.id && (
              <div className="cyber-voice-row">
                <VoiceChat roomId={room.id} user={user} compact />
              </div>
            )}
          </section>

          <section className="cyber-launch-bar">
            <div className="slot-meter">
              <Icon name={playersNeeded ? 'clock' : 'zap'} size={14} />
              <span>
                {playersNeeded
                  ? `${playersNeeded} ${playersNeeded === 1 ? 'SLOT' : 'SLOTS'} OPEN`
                  : 'SQUAD FULL'}
              </span>
              <div className="slot-bars" aria-hidden="true">
                {Array.from({ length: need }, (_, i) => (
                  <i key={i} className={i < room.members.length ? 'on' : ''} />
                ))}
              </div>
            </div>
            {start}
          </section>
        </main>
      ) : (
        <>
          <div className="match-roster-bar">{roster}</div>
          <main className="match-stage">
            {room.status === 'over' && (
              <section className="cyber-over-card">
                {s.winner >= 0 && <WinCelebration />}
                <span className="cyber-badge">
                  <Icon name="trophy" size={12} />
                  <span>VICTORY</span>
                </span>
                <h1>{s.winner < 0 ? 'DRAW MATCH' : `${room.members[s.winner]?.name} WINS`}</h1>
                {start}
              </section>
            )}

            {room.status === 'playing' && (
              <>
                <div className={`who${!local && mine ? ' is-mine' : ''}`}>
                  <Icon name={!local && mine ? 'zap' : 'clock'} size={13} />
                  <span>{!local && mine ? 'YOUR TURN' : `${room.members[s.turn]?.name || 'PLAYER'} TURN`}</span>
                </div>

                {game.kind === 'croc' && (
                  <Croc
                    state={s}
                    onPress={move}
                    optimistic={!!optimistic && optimistic.baseKey === stateKey(room.state)}
                  />
                )}

                {game.kind === 'grid' && (
                  <div className="board" style={{ '--w': game.w }}>
                    {s.board.map((v, i) => (
                      <button key={i} type="button" onClick={() => move(i)}>
                        {v ? (room.gameId === 'xox' ? ['X', 'O'][v - 1] : ['P1', 'P2'])[v - 1] : ''}
                      </button>
                    ))}
                  </div>
                )}

                {game.kind === 'memory' && (
                  <div className="board" style={{ '--w': 4 }}>
                    {s.cards.map((c, i) => (
                      <button key={i} type="button" onClick={() => move(i)}>
                        {s.open.includes(i) || s.done.includes(i) ? c : '?'}
                      </button>
                    ))}
                  </div>
                )}

                {game.kind === 'rps' && (
                  <div className="picks">
                    {[
                      { id: 'rock', label: 'ROCK' },
                      { id: 'paper', label: 'PAPER' },
                      { id: 'scissors', label: 'SCISSORS' },
                    ].map(({ id, label }, i) => (
                      <button key={id} type="button" disabled={!mine} onClick={() => move(i)}>
                        <Icon name={id} size={22} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </main>
        </>
      )}

      {!local && room.id && room.status !== 'lobby' && (
        <div className="match-voice-float">
          <VoiceChat roomId={room.id} user={user} compact />
        </div>
      )}

      <button
        type="button"
        className="cyber-audio-fab"
        onClick={toggleAudio}
        aria-label={muted ? 'Unmute' : 'Mute'}
        title={muted ? 'Unmute' : 'Mute'}
      >
        <Icon name={muted ? 'muted' : 'audio'} size={20} />
      </button>
    </div>
  );
}