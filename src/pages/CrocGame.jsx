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
import { CrocodileScene } from '../game/CrocodileScene.js';
import { audio } from '../game/audio.js';
import { createRoomSync } from '../game/roomSync.js';
import { db } from '../firebase';
import { sendGameInvite } from '../invites.js';

const COLORS = ['#3aa0ff', '#3ddc6a', '#ff4d55', '#ffcb2f', '#b45cff', '#ff8a34'];
const FACES = ['🐸', '🦊', '🐯', '🐼', '🐙', '🦁'];
const TURN_MS = 15000;

const makeRoomCode = () =>
  Math.random().toString(36).slice(2, 6).toUpperCase();

const rand = (n) => Math.floor(Math.random() * n);

const nextAlive = (players, i) => {
  for (let k = 1; k <= players.length; k++) {
    const j = (i + k) % players.length;
    if (players[j].lives > 0) return j;
  }
  return i;
};

const pickTraps = (total, n) =>
  [...Array(total).keys()]
    .sort(() => Math.random() - 0.5)
    .slice(0, Math.min(n, total - 1));

const newGame = (names, teeth, lives, bites) => ({
  players: names.map((name) => ({ name, lives })),
  teeth,
  bites,
  turn: 0,
  pressed: [],
  traps: pickTraps(teeth, bites),
  deadline: Date.now() + TURN_MS,
  evt: { id: Date.now(), type: 'start' },
});

export default function CrocGame({ user, roomId, onHome }) {
  const linkRoom = new URLSearchParams(window.location.search)
    .get('room')
    ?.toUpperCase();

  const [roomCode, setRoomCode] = useState(() =>
    (roomId || linkRoom || makeRoomCode()).toUpperCase()
  );

  // Screens: 'modeSelect' | 'localSetup' | 'hostSetup' | 'waiting' | 'game' | 'winner'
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

  // Online room lobby members
  const [roomDoc, setRoomDoc] = useState(null);
  const [joinedPlayers, setJoinedPlayers] = useState([]);

  const [game, setGame] = useState(null);
  const [alert, setAlert] = useState(null);
  const [tip, setTip] = useState(null);
  const [chat, setChat] = useState([{ who: 'Room', text: `${roomCode} ready` }]);
  const [draft, setDraft] = useState('');
  const [sound, setSound] = useState(true);
  const [music, setMusic] = useState(false);
  const [toast, setToast] = useState('');
  const [left, setLeft] = useState(TURN_MS);

  // Invite modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friendQuery, setFriendQuery] = useState('');
  const [friends, setFriends] = useState([]);
  const [invitedIds, setInvitedIds] = useState({});
  const [sendingId, setSendingId] = useState('');

  const host = useRef(null);
  const scene = useRef(null);
  const sync = useRef(null);
  const state = useRef(null);
  const busy = useRef(false);
  const timers = useRef([]);
  const press = useRef(null);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const log = (who, text) => setChat((c) => [...c.slice(-30), { who, text }]);
  const notify = (t) => {
    setToast(t);
    later(() => setToast(''), 2200);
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

  // External roomId (from accepted invite)
  useEffect(() => {
    if (roomId) {
      setRoomCode(roomId.toUpperCase());
      setPlayMode('online');
      setScreen('waiting');
    }
  }, [roomId]);

  // Keep slot 0 synced with logged-in user
  useEffect(() => {
    if (!user?.name) return;
    setNames((prev) => {
      if (prev[0] === user.name) return prev;
      const next = [...prev];
      next[0] = user.name;
      return next;
    });
  }, [user?.name]);

  // Real Firebase friends for invite panel
  useEffect(() => {
    if (!user?.uid) return;

    let usersMap = new Map();
    let friendIds = [];

    const rebuild = () => {
      setFriends(friendIds.map((id) => usersMap.get(id)).filter(Boolean));
    };

    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      usersMap = new Map(
        snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }])
      );
      rebuild();
    });

    const unsubFriends = onSnapshot(
      collection(db, 'users', user.uid, 'friends'),
      (snap) => {
        friendIds = snap.docs.map((d) => d.id);
        rebuild();
      }
    );

    return () => {
      unsubUsers();
      unsubFriends();
    };
  }, [user?.uid]);

  // Online room presence + auto-start when target count is reached
  useEffect(() => {
    if (playMode !== 'online' || !user?.uid || !roomCode) return;

    const roomRef = doc(db, 'rooms', roomCode);
    const memberRef = doc(db, 'rooms', roomCode, 'members', user.uid);

    void setDoc(
      memberRef,
      {
        uid: user.uid,
        name: user.name || user.email || 'Player',
        photo: user.photo || '',
        joinedAt: serverTimestamp(),
      },
      { merge: true }
    );

    const unsubRoom = onSnapshot(roomRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      setRoomDoc(data);
      if (typeof data.targetCount === 'number') {
        setCount(data.targetCount);
      }
      if (data.status === 'started' && data.gameState && screen === 'waiting') {
        apply(data.gameState);
      }
    });

    const unsubMembers = onSnapshot(
      collection(db, 'rooms', roomCode, 'members'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setJoinedPlayers(list);
      }
    );

    return () => {
      unsubRoom();
      unsubMembers();
      void deleteDoc(memberRef).catch(() => {});
    };
  }, [playMode, user?.uid, user?.name, user?.email, user?.photo, roomCode]);

  function apply(s) {
    if (!s || state.current?.evt?.id === s.evt?.id) return;
    clearTimers();
    state.current = s;
    setGame(s);
    setTip(null);
    setAlert(null);

    const { type, tooth, player } = s.evt || {};
    const sc = scene.current;
    if (!sc) return;

    if (type !== 'bite') {
      sc.setTeeth(s.teeth, s.pressed || []);
      setScreen('game');
      if (type === 'safe') {
        audio.playClick();
        log(s.players[player]?.name || 'Player', 'Safe!');
      }
      return;
    }

    busy.current = true;
    setScreen('game');
    sc.bite(tooth);
    audio.playChomp();

    const p = s.players[player];
    setAlert({ player, name: p?.name || 'Player' });
    log('CHOMP', `${p?.name || 'Player'} got bitten`);
    if (p && !p.lives) audio.playEliminated();

    later(() => {
      busy.current = false;
      sc.locked = false;
      setAlert(null);
      sc.setTeeth(s.teeth, []);
      const alive = s.players.filter((x) => x.lives > 0);
      if (alive.length === 1) {
        setScreen('winner');
        audio.playWin();
      } else {
        const n = { ...state.current, deadline: Date.now() + TURN_MS };
        state.current = n;
        setGame(n);
      }
    }, 1600);
  }

  const commit = async (s) => {
    apply(s);
    sync.current?.send(s);
    if (playMode === 'online' && roomCode) {
      await setDoc(
        doc(db, 'rooms', roomCode),
        {
          status: 'started',
          gameState: s,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }
  };

  press.current = (i) => {
    const s = state.current;
    if (
      !s ||
      busy.current ||
      s.pressed.includes(i) ||
      s.players.filter((p) => p.lives).length < 2
    ) {
      return;
    }
    audio.unlock();
    const bitten = s.traps.includes(i);
    const player = s.turn;
    const players = s.players.map((p, k) =>
      bitten && k === player ? { ...p, lives: p.lives - 1 } : p
    );
    void commit({
      ...s,
      players,
      turn: nextAlive(players, player),
      deadline: Date.now() + TURN_MS,
      pressed: bitten ? [] : [...s.pressed, i],
      traps: bitten ? pickTraps(s.teeth, s.bites) : s.traps,
      evt: {
        id: Date.now() + Math.random(),
        type: bitten ? 'bite' : 'safe',
        tooth: i,
        player,
      },
    });
  };

  const handlers = useRef({});
  handlers.current = { apply, log };

  useEffect(() => {
    scene.current = new CrocodileScene(host.current, {
      onPress: (i) => press.current(i),
      onHover: (p) => {
        setTip(p);
        if (p) audio.playHover();
      },
    });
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
      onState: (s) => handlers.current.apply({ ...s, pressed: s.pressed || [] }),
      onChat: (m) => handlers.current.log(m.who, m.text),
    });
    return () => sync.current?.close();
  }, [playMode, roomCode]);

  useEffect(() => {
    if (screen !== 'game') return;
    const t = setInterval(() => {
      const s = state.current;
      if (!s || busy.current) return;
      const ms = s.deadline - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0) {
        const free = [...Array(s.teeth).keys()].filter(
          (i) => !s.pressed.includes(i)
        );
        if (free.length) press.current(free[rand(free.length)]);
      }
    }, 100);
    return () => clearInterval(t);
  }, [screen]);

  useEffect(() => () => audio.setMusic(false), []);

  const targetCount = roomDoc?.targetCount || count;
  const isHost = !roomDoc?.hostUid || roomDoc.hostUid === user?.uid;

  const chooseLocalMode = () => {
    setPlayMode('local');
    setScreen('localSetup');
  };

  const chooseOnlineMode = () => {
    setPlayMode('online');
    setScreen('hostSetup');
  };

  const hostOnlineRoom = async () => {
    if (!user?.uid) {
      notify('Sign in to host online room');
      return;
    }
    const code = roomCode || makeRoomCode();
    setRoomCode(code);
    await setDoc(
      doc(db, 'rooms', code),
      {
        roomCode: code,
        hostUid: user.uid,
        targetCount: count,
        teeth,
        bites,
        lives,
        status: 'waiting',
        createdAt: serverTimestamp(),
      },
      { merge: true }
    );
    log('Room', `Hosted ${code} waiting for ${count} players`);
    setScreen('waiting');
    setInviteOpen(true);
  };

  const startLocalGame = () => {
    audio.unlock();
    const roster = names
      .slice(0, count)
      .map((n, i) => n.trim() || `Player ${i + 1}`);
    void commit(newGame(roster, teeth, lives, bites));
  };

  const startOnlineGame = () => {
    const needed = roomDoc?.targetCount || count;
    if (joinedPlayers.length < needed) {
      notify(`Waiting for ${needed - joinedPlayers.length} more player(s)`);
      return;
    }
    audio.unlock();
    const roster = joinedPlayers
      .slice(0, needed)
      .map((p, i) => p.name || `Player ${i + 1}`);
    void commit(
      newGame(
        roster,
        roomDoc?.teeth || teeth,
        roomDoc?.lives || lives,
        roomDoc?.bites || bites
      )
    );
  };

  const generateNewCode = () => {
    const nextCode = makeRoomCode();
    setRoomCode(nextCode);
    setInvitedIds({});
    log('Room', `New code: ${nextCode}`);
    notify(`New code: ${nextCode}`);
  };

  const copyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}#croc`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => notify('Invite link copied'), () => notify(`Room: ${roomCode}`));
  };

  const copyCode = () => {
    navigator.clipboard
      ?.writeText(roomCode)
      .then(() => notify(`Code ${roomCode} copied`), () => notify(roomCode));
  };

  const handleInviteFriend = async (friend) => {
    if (!user?.uid) return;
    setSendingId(friend.id);
    try {
      await sendGameInvite({
        fromUser: user,
        toFriend: friend,
        gameId: 'croc',
        gameName: 'Snap Bite 3D',
        roomId: roomCode,
      });
      setInvitedIds((prev) => ({ ...prev, [friend.id]: true }));
      notify(`Invited ${friend.name || 'Friend'}`);
    } finally {
      setSendingId('');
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
    scene.current?.setTeeth(teeth);
    if (playMode === 'online' && roomCode) {
      await updateDoc(doc(db, 'rooms', roomCode), {
        status: 'waiting',
        gameState: null,
      }).catch(() => {});
    }
  };

  const sendChat = (e) => {
    if (e.key !== 'Enter' || !draft.trim()) return;
    const who =
      user?.name ||
      state.current?.players[state.current.turn]?.name ||
      'Player';
    const m = { who, text: draft.trim(), id: Date.now() };
    log(m.who, m.text);
    sync.current?.chat(m);
    setDraft('');
  };

  const filteredFriends = friends.filter((f) => {
    const q = friendQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (f.name || '').toLowerCase().includes(q) ||
      (f.email || '').toLowerCase().includes(q)
    );
  });

  const winner = game?.players.find((p) => p.lives > 0);
  const players =
    game?.players ||
    (playMode === 'online' && joinedPlayers.length
      ? joinedPlayers.slice(0, targetCount).map((p) => ({
          name: p.name || 'Player',
          lives,
        }))
      : names.slice(0, count).map((name) => ({ name, lives })));

  return (
    <main className={alert ? 'app bitten' : 'app'}>
      <div className="stage" ref={host} />

      <header>
        <div className="brand">
          <button type="button" onClick={onHome} aria-label="Home">
            🏠
          </button>
          <h1>SNAP BITE! 3D</h1>
        </div>

        <div className="room">
          {playMode === 'online' ? (
            <>
              <span>ROOM: {roomCode}</span>
              <button type="button" onClick={generateNewCode}>
                🎲 NEW CODE
              </button>
              <button type="button" onClick={() => setInviteOpen(true)}>
                👥 INVITE FRIENDS
              </button>
              <b>
                {joinedPlayers.length}/{targetCount} JOINED
              </b>
            </>
          ) : (
            <b>{playMode === 'local' ? 'LOCAL MULTIPLAYER' : 'SELECT MODE'}</b>
          )}
        </div>

        <nav>
          <button
            type="button"
            aria-label="Toggle sound"
            onClick={() => {
              audio.setMuted(sound);
              setSound(!sound);
            }}
          >
            {sound ? '🔊' : '🔇'}
          </button>
          <button
            type="button"
            aria-label="Toggle music"
            aria-pressed={music}
            onClick={() => {
              audio.setMusic(!music);
              setMusic(!music);
            }}
          >
            {music ? '🎵' : '♪'}
          </button>
          <button
            type="button"
            aria-label="Fullscreen"
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen?.()
            }
          >
            ⛶
          </button>
        </nav>
      </header>

      {screen === 'game' &&
        game &&
        (alert ? (
          <div className="banner hot">
            CHOMP! <em>{alert.name.toUpperCase()}</em> GOT BITTEN! <em>-1 ♥</em>
          </div>
        ) : (
          <div className="banner">
            {game.players[game.turn].name.toUpperCase()}’S TURN! — PRESS A TOOTH
            <i style={{ width: `${(left / TURN_MS) * 100}%` }} />
          </div>
        ))}

      {alert && (
        <div className="chomp">
          CHOMP!<small>-1 LIFE</small>
        </div>
      )}
      {tip && (
        <div className="tip" style={{ left: tip.x, top: tip.y }}>
          CLICK TO PRESS!
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}

      {/* Step 1: Online vs Local Multiplayer */}
      {screen === 'modeSelect' && (
        <section className="modal">
          <h2>Choose Multiplayer Mode</h2>
          <p>Select how you want to play Snap Bite 3D.</p>
          <div className="mode-choices">
            <button type="button" className="go" onClick={chooseOnlineMode}>
              🌐 Online Multiplayer
              <small>Host room, invite friends &amp; wait for all players</small>
            </button>
            <button type="button" className="go" onClick={chooseLocalMode}>
              📱 Local Multiplayer
              <small>Pick player count &amp; pass-and-play on one device</small>
            </button>
          </div>
        </section>
      )}

      {/* Step 2A: Local Multiplayer Player Count Setup */}
      {screen === 'localSetup' && (
        <section className="modal">
          <h2>Local Multiplayer — How many players?</h2>
          <label>
            Players: {count}
            <input
              type="range"
              min="2"
              max="6"
              value={count}
              onChange={(e) => setCount(+e.target.value)}
            />
          </label>
          <div className="names">
            {names.slice(0, count).map((n, i) => (
              <input
                key={i}
                aria-label={`Player ${i + 1} name`}
                value={n}
                maxLength={14}
                style={{ borderColor: COLORS[i] }}
                onChange={(e) =>
                  setNames(
                    names.map((x, k) => (k === i ? e.target.value : x))
                  )
                }
              />
            ))}
          </div>
          <label>
            Teeth: {teeth}
            <input
              type="range"
              min="6"
              max="24"
              value={teeth}
              onChange={(e) => {
                setTeeth(+e.target.value);
                scene.current?.setTeeth(+e.target.value);
              }}
            />
          </label>
          <label>
            Biting teeth: {bites}
            <input
              type="range"
              min="1"
              max="5"
              value={bites}
              onChange={(e) => setBites(+e.target.value)}
            />
          </label>
          <label>
            Hearts: {lives}
            <input
              type="range"
              min="1"
              max="5"
              value={lives}
              onChange={(e) => setLives(+e.target.value)}
            />
          </label>
          <div className="modal-actions">
            <button type="button" onClick={() => setScreen('modeSelect')}>
              ← Back
            </button>
            <button type="button" className="go" onClick={startLocalGame}>
              Start Local Game
            </button>
          </div>
        </section>
      )}

      {/* Step 2B: Online Host Setup */}
      {screen === 'hostSetup' && (
        <section className="modal">
          <h2>Host Online Multiplayer</h2>
          <label>
            Total Players Needed: {count}
            <input
              type="range"
              min="2"
              max="6"
              value={count}
              onChange={(e) => setCount(+e.target.value)}
            />
          </label>
          <label>
            Teeth: {teeth}
            <input
              type="range"
              min="6"
              max="24"
              value={teeth}
              onChange={(e) => {
                setTeeth(+e.target.value);
                scene.current?.setTeeth(+e.target.value);
              }}
            />
          </label>
          <label>
            Biting teeth: {bites}
            <input
              type="range"
              min="1"
              max="5"
              value={bites}
              onChange={(e) => setBites(+e.target.value)}
            />
          </label>
          <label>
            Hearts: {lives}
            <input
              type="range"
              min="1"
              max="5"
              value={lives}
              onChange={(e) => setLives(+e.target.value)}
            />
          </label>
          <div className="modal-actions">
            <button type="button" onClick={() => setScreen('modeSelect')}>
              ← Back
            </button>
            <button type="button" className="go" onClick={hostOnlineRoom}>
              Host &amp; Wait for {count} Players
            </button>
          </div>
        </section>
      )}

      {/* Step 3B: Online Waiting Room */}
      {screen === 'waiting' && (
        <section className="modal">
          <h2>Waiting for Players…</h2>
          <p>
            Room <b>{roomCode}</b> •{' '}
            <b>
              {joinedPlayers.length} / {targetCount}
            </b>{' '}
            joined
          </p>

          <ul className="waiting-list">
            {Array.from({ length: targetCount }, (_, i) => {
              const member = joinedPlayers[i];
              return (
                <li key={i} className={member ? 'ready' : 'slot'}>
                  <span>{member ? '✅' : '⏳'}</span>
                  <b>{member ? member.name : `Waiting for Player ${i + 1}...`}</b>
                </li>
              );
            })}
          </ul>

          <div className="modal-actions">
            <button type="button" onClick={() => setInviteOpen(true)}>
              👥 Invite Friends / Code
            </button>
            {isHost ? (
              <button
                type="button"
                className="go"
                disabled={joinedPlayers.length < targetCount}
                onClick={startOnlineGame}
              >
                {joinedPlayers.length < targetCount
                  ? `Wait (${targetCount - joinedPlayers.length} left)`
                  : 'Start Game'}
              </button>
            ) : (
              <small>Host will start once all {targetCount} players join.</small>
            )}
          </div>
        </section>
      )}

      {/* Fortnite-style Invite Modal */}
      {inviteOpen && (
        <div
          className="invite-backdrop"
          onClick={() => setInviteOpen(false)}
        >
          <section
            className="modal invite-party-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="invite-party-head">
              <h2>Invite to Party</h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="party-code-bar">
              <div>
                <small>Party Code</small>
                <strong>{roomCode}</strong>
              </div>
              <div className="party-code-actions">
                <button type="button" onClick={generateNewCode}>
                  🎲 Generate
                </button>
                <button type="button" onClick={copyCode}>
                  Copy Code
                </button>
                <button type="button" className="go" onClick={copyLink}>
                  Copy Link
                </button>
              </div>
            </div>

            <input
              type="text"
              className="party-search"
              placeholder="Search friends..."
              value={friendQuery}
              onChange={(e) => setFriendQuery(e.target.value)}
            />

            <div className="party-friends-list">
              {filteredFriends.length === 0 ? (
                <p className="party-empty">No friends found.</p>
              ) : (
                filteredFriends.map((friend) => {
                  const sent = !!invitedIds[friend.id];
                  return (
                    <div key={friend.id} className="party-friend-row">
                      <div>
                        <b>{friend.name || 'Player'}</b>
                        <small>
                          {friend.online ? '🟢 Online' : '⚪ Offline'} •{' '}
                          {friend.email}
                        </small>
                      </div>
                      <button
                        type="button"
                        disabled={sent || sendingId === friend.id}
                        onClick={() => handleInviteFriend(friend)}
                      >
                        {sent ? 'Invited ✓' : '+ Invite'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {screen === 'winner' && winner && (
        <section className="modal">
          <h2>🏆 {winner.name} wins!</h2>
          <button
            type="button"
            className="go"
            onClick={playMode === 'online' ? startOnlineGame : startLocalGame}
          >
            Play again
          </button>
        </section>
      )}

      {screen === 'winner' &&
        Array.from({ length: 60 }, (_, i) => (
          <i
            key={i}
            className="confetti"
            style={{
              left: `${(i * 17) % 100}%`,
              background: COLORS[i % 6],
              animationDelay: `${(i % 20) * -0.15}s`,
            }}
          />
        ))}

      <ul className="dock">
        {players.map((p, i) => (
          <li
            key={i}
            style={{ '--c': COLORS[i] }}
            className={[
              screen === 'game' && !alert && game?.turn === i && 'turn',
              alert?.player === i && 'hit',
              !p.lives && 'out',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span className="face">{p.lives ? FACES[i] : '💀'}</span>
            <strong>{p.name}</strong>
            <span>{p.lives} ♥</span>
            <mark>
              {alert?.player === i
                ? '-1 LIFE'
                : !p.lives
                ? 'ELIMINATED'
                : 'YOUR TURN'}
            </mark>
          </li>
        ))}
      </ul>

      <aside className="chat">
        <div ref={(el) => el && (el.scrollTop = el.scrollHeight)}>
          {chat.map((m, i) => (
            <p key={i}>
              <b>{m.who}:</b> {m.text}
            </p>
          ))}
        </div>
        <input
          placeholder="Type a message…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={sendChat}
        />
      </aside>

      <div className="utils">
        <button type="button" onClick={resetToModeSelect}>
          RESET / CHANGE MODE
        </button>
        {playMode === 'online' && (
          <button type="button" onClick={() => setInviteOpen(true)}>
            PARTY CODE: {roomCode}
          </button>
        )}
      </div>
    </main>
  );
}