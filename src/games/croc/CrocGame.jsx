import { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { CrocodileScene } from './CrocodileScene.js';
import { audio } from '../../shared/audio.js';
import { createRoomSync } from './roomSync.js';
import { newGame, pressTooth, aliveCount, TURN_MS } from './crocLogic.js';
import { db } from '../../shared/firebase.js';
import { sendInvite } from '../../shared/party.js';
import { Home, ArrowLeft, Dices, Users, Volume2, VolumeX, Music, Music2, Maximize, Skull, Heart, Hand, Globe, Smartphone, Check, Hourglass, X, Trophy, Bird, Squirrel, Cat, Rabbit, Fish, Dog, Circle } from 'lucide-react';
import './CrocGame.css';

// Snap Bite 3D — crocodile teeth multiplayer.
//  - Local: pass-and-play on one phone/laptop (2-6 players).
//  - Online: host a room code, friends join from their own devices.
//    State lives in Firestore `crocRooms/{code}` (separate from the
//    party.js `rooms` schema so the two systems never clash).
//  - Press reaction is instant: the 3D tooth sinks + jaw trembles +
//    suspense sound on pointerdown, before any network round-trip.
//    Online, only the player whose turn it is can press; everyone else
//    watches the same bite/safe animation when the state arrives.

const COLORS = ['#3aa0ff', '#3ddc6a', '#ff4d55', '#ffcb2f', '#b45cff', '#ff8a34'];
const FACES = [Bird, Squirrel, Cat, Rabbit, Fish, Dog]; // lucide avatar icons, coloured per player
const makeRoomCode = () => Math.random().toString(36).slice(2, 6).toUpperCase();

export default function CrocGame({ user, roomId, onHome }) {
  const linkRoom = new URLSearchParams(window.location.search).get('room')?.toUpperCase();

  const [roomCode, setRoomCode] = useState(() => (roomId || linkRoom || makeRoomCode()).toUpperCase());
  // 'modeSelect' | 'localSetup' | 'hostSetup' | 'waiting' | 'game' | 'winner'
  const [screen, setScreen] = useState(linkRoom ? 'waiting' : 'modeSelect');
  const [playMode, setPlayMode] = useState(linkRoom ? 'online' : null);

  const [lives, setLives] = useState(2);
  const [bites, setBites] = useState(1);
  const [teeth, setTeeth] = useState(16);
  const [count, setCount] = useState(4);
  const [names, setNames] = useState(() => {
    const base = COLORS.map((_, i) => `Player ${i + 1}`);
    if (user?.name) base[0] = user.name;
    return base;
  });

  const [roomDoc, setRoomDoc] = useState(null);
  const [joinedPlayers, setJoinedPlayers] = useState([]);
  const [game, setGame] = useState(null);
  const [alert, setAlert] = useState(null); // { player, name, eliminated, winner }
  const [tip, setTip] = useState(null);
  const [chat, setChat] = useState([{ who: 'Room', text: 'Snap Bite ready' }]);
  const [draft, setDraft] = useState('');
  const [sound, setSound] = useState(true);
  const [music, setMusic] = useState(false);
  const [toast, setToast] = useState('');
  const [left, setLeft] = useState(TURN_MS);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friendQuery, setFriendQuery] = useState('');
  const [friends, setFriends] = useState([]);
  const [invitedIds, setInvitedIds] = useState({});

  const host = useRef(null);
  const scene = useRef(null);
  const sync = useRef(null);
  const state = useRef(null);
  const busy = useRef(false);
  const timers = useRef([]);
  const press = useRef(null);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const modeRef = useRef(playMode);
  modeRef.current = playMode;

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const log = (who, text) => setChat((c) => [...c.slice(-30), { who, text }]);
  const notify = (t) => {
    setToast(t);
    later(() => setToast(''), 2400);
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    busy.current = false;
    if (scene.current) {
      scene.current.locked = false;
      scene.current.biteAt = 0;
    }
  };

  useEffect(() => {
    if (roomId) {
      setRoomCode(roomId.toUpperCase());
      setPlayMode('online');
      setScreen('waiting');
    }
  }, [roomId]);

  // Friends list for the invite panel (same collections Social.jsx uses)
  useEffect(() => {
    if (!user?.uid) return;
    let usersMap = new Map();
    let friendIds = [];
    const rebuild = () => setFriends(friendIds.map((id) => usersMap.get(id)).filter(Boolean));
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      usersMap = new Map(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
      rebuild();
    });
    const unsubFriends = onSnapshot(collection(db, 'users', user.uid, 'friends'), (snap) => {
      friendIds = snap.docs.map((d) => d.id);
      rebuild();
    });
    return () => {
      unsubUsers();
      unsubFriends();
    };
  }, [user?.uid]);

  // Online room presence. Members sorted by join time so every device
  // agrees on player order (turn ownership depends on it).
  useEffect(() => {
    if (playMode !== 'online' || !user?.uid || !roomCode) return;
    const roomRef = doc(db, 'crocRooms', roomCode);
    const memberRef = doc(db, 'crocRooms', roomCode, 'members', user.uid);
    void setDoc(
      memberRef,
      { uid: user.uid, name: user.name || user.email || 'Player', photo: user.photo || '', joinedAt: Date.now() },
      { merge: true }
    );
    const unsubRoom = onSnapshot(roomRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      setRoomDoc(data);
      if (typeof data.targetCount === 'number') setCount(data.targetCount);
      if (data.status === 'started' && data.gameState) apply(data.gameState);
    });
    const unsubMembers = onSnapshot(collection(db, 'crocRooms', roomCode, 'members'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
      setJoinedPlayers(list);
    });
    return () => {
      unsubRoom();
      unsubMembers();
      void deleteDoc(memberRef).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playMode, user?.uid, user?.name, user?.email, user?.photo, roomCode]);

  // Apply a new authoritative state and play its animation.
  // Bite sequence: CHOMP animation -> "-1 life" or "ELIMINATED" banner
  // -> remaining players continue -> winner screen only at the very end.
  function apply(s) {
    if (!s || state.current?.evt?.id === s.evt?.id) return;
    clearTimers();
    state.current = s;
    setGame(s);
    setTip(null);
    const { type, tooth, player, eliminated, winner } = s.evt || {};
    const sc = scene.current;
    if (!sc) return;

    if (type !== 'bite') {
      sc.setTeeth(s.teeth, s.pressed || []);
      setAlert(null);
      setScreen('game');
      if (type === 'safe') {
        audio.playClick();
        log(s.players[player]?.name || 'Player', 'Safe!');
      }
      return;
    }

    busy.current = true;
    setScreen('game');
    sc.bite(tooth); // full jaw slam, only on the fault tooth
    audio.playChomp();
    const p = s.players[player];
    setAlert({ player, name: p?.name || 'Player', eliminated, winner });
    log('CHOMP', eliminated ? `${p?.name} eliminated!` : `${p?.name} got bitten, -1 life`);
    if (eliminated) later(() => audio.playEliminated(), 500);

    // Hold the bite on screen long enough to read it. Elimination gets
    // a longer beat; the winner screen comes after, never instead of it.
    later(
      () => {
        busy.current = false;
        sc.locked = false;
        sc.biteAt = 0;
        setAlert(null);
        sc.setTeeth(s.teeth, []); // fresh teeth, new fault tooth hidden
        if (winner !== null && winner !== undefined) {
          setScreen('winner');
          audio.playWin();
        } else {
          const n = { ...state.current, deadline: Date.now() + TURN_MS };
          state.current = n;
          setGame(n);
          log('Room', `Round ${s.round} — ${s.players[s.turn].name}'s turn`);
        }
      },
      eliminated ? 3000 : 2100
    );
  }

  const commit = (s) => {
    apply(s); // local first: zero waiting
    sync.current?.send(s);
    if (modeRef.current === 'online' && roomCode) {
      void setDoc(
        doc(db, 'crocRooms', roomCode),
        { status: 'started', gameState: s, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => notify('Network slow — state saved locally, retrying sync'));
    }
  };

  // Is it MY turn? Local: always (pass-and-play). Online: only the
  // player whose uid owns the current turn slot.
  const myTurn = (s) =>
    modeRef.current !== 'online' || !user?.uid || s.players[s.turn]?.uid === user.uid;

  press.current = (i) => {
    const s = state.current;
    if (!s || busy.current || screenRef.current !== 'game') return;
    if (!myTurn(s)) {
      notify(`Wait — ${s.players[s.turn].name}'s turn`);
      return;
    }
    const next = pressTooth(s, i);
    if (!next) return;
    audio.unlock();
    audio.playSuspense(); // instant horror riser, same frame as the tap
    commit(next);
  };

  const handlers = useRef({});
  handlers.current = { apply, log };

  useEffect(() => {
    try {
      scene.current = new CrocodileScene(host.current, {
        onPress: (i) => press.current(i),
        onHover: (p) => {
          setTip(p);
          if (p) audio.playHover();
        },
      });
    } catch {
      notify('3D view unavailable — using the game controls');
    }
    return () => {
      clearTimers();
      scene.current?.dispose();
      scene.current = null;
      state.current = null;
    };
  }, []);

  useEffect(() => {
    if (playMode !== 'online') return;
    sync.current = createRoomSync({
      mode: 'online',
      room: roomCode,
      getState: () => state.current,
      onState: (s) => handlers.current.apply(s),
      onChat: (m) => handlers.current.log(m.who, m.text),
    });
    return () => sync.current?.close();
  }, [playMode, roomCode]);

  // Turn timer. Only the turn owner's device auto-presses on timeout,
  // so online games never get double moves from every client at once.
  useEffect(() => {
    if (screen !== 'game') return;
    const t = setInterval(() => {
      const s = state.current;
      if (!s || busy.current) return;
      const ms = s.deadline - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0 && myTurn(s)) {
        const free = [...Array(s.teeth).keys()].filter((i) => !s.pressed.includes(i));
        if (free.length) press.current(free[Math.floor(Math.random() * free.length)]);
      }
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  useEffect(() => () => audio.setMusic(false), []);

  const targetCount = roomDoc?.targetCount || count;
  const isHost = !roomDoc?.hostUid || roomDoc.hostUid === user?.uid;

  const startLocalGame = () => {
    audio.unlock();
    const roster = names.slice(0, count).map((n, i) => ({ name: n.trim() || `Player ${i + 1}` }));
    commit(newGame(roster, { teeth, lives, bites }));
  };

  const hostOnlineRoom = async () => {
    if (!user?.uid) return notify('Sign in to host an online room');
    await setDoc(
      doc(db, 'crocRooms', roomCode),
      { roomCode, hostUid: user.uid, targetCount: count, teeth, bites, lives, status: 'waiting', createdAt: serverTimestamp() },
      { merge: true }
    );
    log('Room', `Hosted ${roomCode}, waiting for ${count} players`);
    setScreen('waiting');
    setInviteOpen(true);
  };

  const startOnlineGame = () => {
    const needed = roomDoc?.targetCount || count;
    if (joinedPlayers.length < needed) {
      return notify(`Waiting for ${needed - joinedPlayers.length} more player(s)`);
    }
    audio.unlock();
    const roster = joinedPlayers.slice(0, needed).map((p) => ({ uid: p.uid || p.id, name: p.name || 'Player' }));
    commit(
      newGame(roster, {
        teeth: roomDoc?.teeth || teeth,
        lives: roomDoc?.lives || lives,
        bites: roomDoc?.bites || bites,
      })
    );
  };

  const generateNewCode = () => {
    const next = makeRoomCode();
    setRoomCode(next);
    setInvitedIds({});
    notify(`New code: ${next}`);
  };
  const copyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}#croc`;
    navigator.clipboard?.writeText(url).then(() => notify('Invite link copied'), () => notify(`Room: ${roomCode}`));
  };
  const copyCode = () => {
    navigator.clipboard?.writeText(roomCode).then(() => notify(`Code ${roomCode} copied`), () => notify(roomCode));
  };

  const handleInviteFriend = async (friend) => {
    if (!user?.uid) return;
    try {
      // Existing party.js invite system (invites collection + popup).
      await sendInvite(user, friend.id, roomCode, 'croc');
      setInvitedIds((prev) => ({ ...prev, [friend.id]: true }));
      notify(`Invited ${friend.name || 'Friend'}`);
    } catch {
      notify('Invite failed — share the room code instead');
    }
  };

  const resetToModeSelect = async () => {
    clearTimers();
    state.current = null;
    setGame(null);
    setAlert(null);
    setPlayMode(null);
    setRoomDoc(null);
    setScreen('modeSelect');
    scene.current?.setTeeth(teeth, []);
    if (playMode === 'online' && roomCode) {
      await updateDoc(doc(db, 'crocRooms', roomCode), { status: 'waiting', gameState: null }).catch(() => {});
    }
  };

  const sendChat = (e) => {
    if (e.key !== 'Enter' || !draft.trim()) return;
    const who = user?.name || state.current?.players[state.current.turn]?.name || 'Player';
    const m = { who, text: draft.trim(), id: Date.now() };
    log(m.who, m.text);
    sync.current?.chat(m);
    setDraft('');
  };

  const filteredFriends = friends.filter((f) => {
    const q = friendQuery.trim().toLowerCase();
    return !q || (f.name || '').toLowerCase().includes(q) || (f.email || '').toLowerCase().includes(q);
  });

  const winner = game && game.winner !== null ? game.players[game.winner] : null;
  const players =
    game?.players ||
    (playMode === 'online' && joinedPlayers.length
      ? joinedPlayers.slice(0, targetCount).map((p) => ({ name: p.name || 'Player', lives }))
      : names.slice(0, count).map((name) => ({ name, lives })));
  const settings = (showNames) => (
    <>
      {showNames && (
        <div className="croc-names">
          {names.slice(0, count).map((n, i) => (
            <input
              key={i}
              aria-label={`Player ${i + 1} name`}
              value={n}
              maxLength={14}
              style={{ borderColor: COLORS[i] }}
              onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))}
            />
          ))}
        </div>
      )}
      <label>
        Teeth: {teeth}
        <input type="range" min="6" max="24" value={teeth} onChange={(e) => { setTeeth(+e.target.value); scene.current?.setTeeth(+e.target.value, []); }} />
      </label>
      <label>
        Biting teeth: {bites}
        <input type="range" min="1" max="5" value={bites} onChange={(e) => setBites(+e.target.value)} />
      </label>
      <label>
        Lives (hearts): {lives}
        <input type="range" min="1" max="5" value={lives} onChange={(e) => setLives(+e.target.value)} />
      </label>
    </>
  );

  return (
    <main className={alert ? 'croc-app bitten' : 'croc-app'}>
      <div className="croc-stage" ref={host} />

      <header className="croc-head">
        <div className="croc-brand">
          <button type="button" onClick={onHome} aria-label="Home"><Home size={19} /></button>
          <h1>SNAP BITE! 3D</h1>
        </div>
        <div className="croc-room">
          {playMode === 'online' ? (
            <>
              <span>ROOM: {roomCode}</span>
              <button type="button" onClick={generateNewCode}><Dices size={16} /> NEW CODE</button>
              <button type="button" onClick={() => setInviteOpen(true)}><Users size={16} /> INVITE</button>
              <b>{joinedPlayers.length}/{targetCount} JOINED</b>
            </>
          ) : (
            <b>{playMode === 'local' ? 'LOCAL MULTIPLAYER' : 'SELECT MODE'}</b>
          )}
        </div>
        <nav className="croc-nav">
          <button type="button" aria-label="Toggle sound" onClick={() => { audio.setMuted(sound); setSound(!sound); }}>
            {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
          </button>
          <button type="button" aria-label="Toggle swamp ambience" aria-pressed={music} onClick={() => { audio.unlock(); audio.setMusic(!music); setMusic(!music); }}>
            {music ? <Music size={19} /> : <Music2 size={19} />}
          </button>
          <button
            type="button"
            aria-label="Fullscreen"
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}
          >
            <Maximize size={19} />
          </button>
        </nav>
      </header>

      {screen === 'game' && game && (
        alert ? (
          <div className="croc-banner hot">
            {alert.eliminated
              ? <><Skull size={22} /> <em>{alert.name.toUpperCase()}</em> ELIMINATED!</>
              : <>CHOMP! <em>{alert.name.toUpperCase()}</em> GOT BITTEN! <em>-1 <Heart size={18} fill="currentColor" /></em></>}
          </div>
        ) : (
          <div className="croc-banner">
            {game.players[game.turn].name.toUpperCase()}’S TURN — PRESS A TOOTH… IF YOU DARE
            <i style={{ width: `${(left / TURN_MS) * 100}%` }} />
          </div>
        )
      )}

      {alert && (
        <div className="croc-chomp">
          {alert.eliminated ? 'ELIMINATED!' : 'CHOMP!'}
          <small>{alert.name} {alert.eliminated ? 'is out' : '-1 LIFE'}</small>
        </div>
      )}
      {tip && screen === 'game' && (
        <div className="croc-tip" style={{ left: tip.x, top: tip.y }}><Hand size={24} /></div>
      )}
      {toast && <div className="croc-toast">{toast}</div>}

      {screen === 'modeSelect' && (
        <section className="croc-modal">
          <h2>Choose Multiplayer Mode</h2>
          <p>One tooth bites. Every press is a scare. Last player standing wins.</p>
          <div className="croc-mode-choices">
            <button type="button" className="croc-go" onClick={() => { setPlayMode('online'); setScreen('hostSetup'); }}>
              <Globe size={19} /> Online Multiplayer
              <small>Host a room, invite friends, play from separate phones</small>
            </button>
            <button type="button" className="croc-go" onClick={() => { setPlayMode('local'); setScreen('localSetup'); }}>
              <Smartphone size={19} /> Local Multiplayer
              <small>Pass-and-play on this one device</small>
            </button>
          </div>
        </section>
      )}

      {screen === 'localSetup' && (
        <section className="croc-modal">
          <h2>Local — how many players?</h2>
          <label>
            Players: {count}
            <input type="range" min="2" max="6" value={count} onChange={(e) => setCount(+e.target.value)} />
          </label>
          {settings(true)}
          <div className="croc-actions">
            <button type="button" onClick={() => setScreen('modeSelect')}><ArrowLeft size={14} /> Back</button>
            <button type="button" className="croc-go" onClick={startLocalGame}>Start Local Game</button>
          </div>
        </section>
      )}

      {screen === 'hostSetup' && (
        <section className="croc-modal">
          <h2>Host Online Multiplayer</h2>
          <label>
            Total players needed: {count}
            <input type="range" min="2" max="6" value={count} onChange={(e) => setCount(+e.target.value)} />
          </label>
          {settings(false)}
          <div className="croc-actions">
            <button type="button" onClick={() => setScreen('modeSelect')}><ArrowLeft size={14} /> Back</button>
            <button type="button" className="croc-go" onClick={hostOnlineRoom}>Host &amp; Wait for {count} Players</button>
          </div>
        </section>
      )}

      {screen === 'waiting' && (
        <section className="croc-modal">
          <h2>Waiting for Players…</h2>
          <p>Room <b>{roomCode}</b> • <b>{joinedPlayers.length} / {targetCount}</b> joined</p>
          <ul className="croc-waiting">
            {Array.from({ length: targetCount }, (_, i) => {
              const member = joinedPlayers[i];
              return (
                <li key={i} className={member ? 'ready' : 'slot'}>
                  <span>{member ? <Check size={18} color="#22c55e" /> : <Hourglass size={18} />}</span>
                  <b>{member ? member.name : `Waiting for Player ${i + 1}...`}</b>
                </li>
              );
            })}
          </ul>
          <div className="croc-actions">
            <button type="button" onClick={() => setInviteOpen(true)}><Users size={16} /> Invite / Code</button>
            {isHost ? (
              <button type="button" className="croc-go" disabled={joinedPlayers.length < targetCount} onClick={startOnlineGame}>
                {joinedPlayers.length < targetCount ? `Wait (${targetCount - joinedPlayers.length} left)` : 'Start Game'}
              </button>
            ) : (
              <small>Host will start once all {targetCount} players join.</small>
            )}
          </div>
        </section>
      )}

      {inviteOpen && (
        <div className="croc-backdrop" onClick={() => setInviteOpen(false)}>
          <section className="croc-modal croc-invite" onClick={(e) => e.stopPropagation()}>
            <div className="croc-invite-head">
              <h2>Invite to Party</h2>
              <button type="button" onClick={() => setInviteOpen(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="croc-code-bar">
              <div>
                <small>Party Code</small>
                <strong>{roomCode}</strong>
              </div>
              <div className="croc-actions">
                <button type="button" onClick={generateNewCode}><Dices size={16} /> Generate</button>
                <button type="button" onClick={copyCode}>Copy Code</button>
                <button type="button" className="croc-go" onClick={copyLink}>Copy Link</button>
              </div>
            </div>
            <input type="text" placeholder="Search friends..." value={friendQuery} onChange={(e) => setFriendQuery(e.target.value)} />
            <div className="croc-friends">
              {filteredFriends.length === 0 ? (
                <p>No friends found. Share the room code or link instead.</p>
              ) : (
                filteredFriends.map((friend) => (
                  <div key={friend.id} className="croc-friend">
                    <div>
                      <b>{friend.name || 'Player'}</b>
                      <small>{friend.online ? <><Circle size={10} fill="#22c55e" color="#22c55e" /> Online</> : <><Circle size={10} fill="#9ca3af" color="#9ca3af" /> Offline</>}</small>
                    </div>
                    <button type="button" disabled={!!invitedIds[friend.id]} onClick={() => handleInviteFriend(friend)}>
                      {invitedIds[friend.id] ? <>Invited <Check size={14} /></> : '+ Invite'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {screen === 'winner' && winner && (
        <section className="croc-modal">
          <h2><Trophy size={26} /> {winner.name} wins!</h2>
          <p>Last player standing — the croc is still hungry…</p>
          <div className="croc-actions">
            <button type="button" onClick={resetToModeSelect}>Change Mode</button>
            <button type="button" className="croc-go" onClick={playMode === 'online' ? startOnlineGame : startLocalGame}>
              Play again
            </button>
          </div>
        </section>
      )}
      {screen === 'winner' &&
        Array.from({ length: 60 }, (_, i) => (
          <i
            key={i}
            className="croc-confetti"
            style={{ left: `${(i * 17) % 100}%`, background: COLORS[i % 6], animationDelay: `${(i % 20) * -0.15}s` }}
          />
        ))}

      <ul className="croc-dock">
        {players.map((p, i) => (
          <li
            key={i}
            style={{ '--c': COLORS[i] }}
            className={[
              screen === 'game' && !alert && game?.turn === i && 'turn',
              alert?.player === i && 'hit',
              !p.lives && 'out',
            ].filter(Boolean).join(' ')}
          >
            <span className="croc-face" style={{ color: COLORS[i], display: 'inline-grid', placeItems: 'center', width: 34, height: 34, borderRadius: '50%', background: 'rgba(255,255,255,.12)' }}>{p.lives ? (() => { const FaceIcon = FACES[i % FACES.length]; return <FaceIcon size={22} />; })() : <Skull size={22} />}</span>
            <strong>{p.name}</strong>
            <span>{p.lives > 0 ? Array.from({ length: p.lives }, (_, k) => <Heart key={k} size={14} fill="#ff4d6d" color="#ff4d6d" />) : '—'}</span>
            <mark>
              {alert?.player === i
                ? alert.eliminated ? 'ELIMINATED' : '-1 LIFE'
                : !p.lives
                ? 'ELIMINATED'
                : screen === 'game' && game?.turn === i
                ? 'YOUR TURN'
                : ''}
            </mark>
          </li>
        ))}
      </ul>

      <aside className="croc-chat">
        <div ref={(el) => el && (el.scrollTop = el.scrollHeight)}>
          {chat.map((m, i) => (
            <p key={i}><b>{m.who}:</b> {m.text}</p>
          ))}
        </div>
        <input placeholder="Type a message…" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={sendChat} />
      </aside>

      <div className="croc-utils">
        <button type="button" onClick={resetToModeSelect}>RESET / CHANGE MODE</button>
        {playMode === 'online' && <button type="button" onClick={() => setInviteOpen(true)}>PARTY CODE: {roomCode}</button>}
      </div>
    </main>
  );
}
