import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Volume2, VolumeX, Dices, Gamepad2, Dumbbell, Zap, Divide,
  Scissors, Brain, CircleDot, Rat, Worm, Lightbulb, Puzzle,
} from 'lucide-react';
import { gameIcon } from './platform/gameIcons.js';
import Login from './platform/Login.jsx';
import Home from './platform/Home.jsx';
import Lobby from './platform/Lobby.jsx';
import Match from './platform/Match.jsx';
import Social from './platform/Social.jsx';
import Navbar from './platform/Navbar.jsx';
import { gameById } from './platform/registry.js';
import { login, logout, onUserChange } from './shared/auth.js';
import * as party from './shared/party.js';
import { GAMES } from './shared/partyGames.js';
import { audio } from './shared/audio.js';

// Every game is a lazy chunk (one folder per game under src/games/<id>/):
// nothing game-sized loads until played, and card hover/focus prefetches
// the chunk so the tap itself has zero loading delay.
const GAME_LOADERS = {
  uno: () => import('./games/uno/UnoGame.jsx'),
  rps: () => import('./games/rps/RpsArena.jsx'),
  runner: () => import('./games/runner/RunnerGame.jsx'),
  tug: () => import('./games/tug/TugGame.jsx'),
  math: () => import('./games/math/MathDuel.jsx'),
  water: () => import('./games/water/WaterFill.jsx'),
  dino: () => import('./games/dino/Dino.jsx'),
  cards: () => import('./games/cards/Cards.jsx'),
};
const ARENA_GAMES = Object.fromEntries(
  ['uno', 'rps', 'runner', 'tug', 'math', 'water'].map((id) => [id, lazy(GAME_LOADERS[id])]),
);
const LOCAL_GAMES = { dino: lazy(GAME_LOADERS.dino), cards: lazy(GAME_LOADERS.cards) };
// Mini Games list + components live in one lazy module too.
let minisPromise = null;
const loadMinis = () => (minisPromise ??= import('./games/minis/Minis.jsx').then((m) => m.MINIS));
// Warm a game's chunk ahead of the tap (hover/focus on its card).
const prefetchGame = (id) => {
  if (id === 'minis') loadMinis().catch(() => { minisPromise = null; });
  else if (id === 'croc') import('./games/croc/CrocodileScene.js').catch(() => {});
  else GAME_LOADERS[id]?.().catch(() => {});
};
// MINIS entries: [id, lucideIconName, name, Component] (or the shorter
// [id, name, Component]). The icon name is mapped to its component below.
const MINI_ICON_BY_NAME = {
  Dumbbell, Zap, Divide, Scissors, Brain, CircleDot, Rat, Worm, Lightbulb, Puzzle,
};
const MINI_ICONS = { // fallback by id if a tuple ever lacks the icon name
  tug: Dumbbell, react: Zap, math: Divide, rps: Scissors, memory: Brain,
  four: CircleDot, mole: Rat, snake: Worm, lights: Lightbulb, slide: Puzzle,
};
// entry[1] is a Lucide icon-name string — resolve it to the component.
const normalizeMini = (entry) => (entry.length >= 4
  ? { id: entry[0], Icon: MINI_ICON_BY_NAME[entry[1]] || MINI_ICONS[entry[0]] || Gamepad2, name: entry[2], Component: entry[3] }
  : { id: entry[0], Icon: MINI_ICONS[entry[0]] || Gamepad2, name: entry[1], Component: entry[2] });
// Online party gameplay (Firestore sync) exists for these ids.
const isOnlineGame = (id) => !!GAMES[id];

function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, '');
  const join = h.match(/^join\/([A-Za-z0-9]{4,10})$/);
  if (join) return { join: join[1].toUpperCase() };
  if (gameById(h)) return { lobby: h };
  if (h === 'games') return { page: 'home', view: 'games' };
  if (h === 'home' || h === '') return { page: 'home', view: 'welcome' };
  return {};
}
const setHash = (h) => {
  const next = h ? `#${h}` : '';
  if (window.location.hash !== next) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${next}`);
  }
};

export default function App() {
  const [user, setUser] = useState(undefined);
  const [page, setPage] = useState('home'); // home|lobby|play|match|local|profile
  const [homeView, setHomeView] = useState(() => parseHash().view || 'welcome');
  const [gameId, setGameId] = useState(() => parseHash().lobby || null);
  const [miniId, setMiniId] = useState(null);
  const [pendingJoin, setPendingJoin] = useState(() => parseHash().join || null);
  const [muted, setMutedUi] = useState(() => audio.isMuted());
  const [searchQuery, setSearchQuery] = useState('');
  const [roomId, setRoomId] = useState(null);
  const [room, setRoom] = useState(null);
  const [invites, setInvites] = useState([]);
  const [social, setSocial] = useState(false);
  const [local, setLocal] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [highlightId, setHighlightId] = useState(null);
  const [minis, setMinis] = useState(null); // lazy MINIS list, loaded on demand
  const joinTried = useRef('');
  // Games-list scroll memory: leave a game -> same list, same position.
  const listMemory = useRef({ scrollY: 0, view: 'games', gameId: null });
  const playing = room?.status === 'playing';
  const popup = invites[0];
  useEffect(() => {
    if (gameId === 'minis' && page === 'play' && !minis) {
      loadMinis().then(setMinis).catch(() => { minisPromise = null; });
    }
  }, [gameId, page, minis]);
  const inGame = page === 'play' || page === 'match' || page === 'local';
  // Full-screen rule: inside ANY game (play/match/local/minis) and in the
  // lobby there is NO platform navbar, bottom nav or sound FAB — only the
  // game's own HUD, back/leave and the mic dock. Lobby keeps its back btn.
  const hideChrome = inGame || page === 'lobby';

  useEffect(() => onUserChange(setUser), []);
  useEffect(() => { if (user) party.cleanup(user.uid).catch(console.warn); }, [user?.uid]);
  useEffect(() => {
    const show = (e) => { setNote(e.detail); setTimeout(() => setNote(''), 5000); };
    addEventListener('oops', show);
    return () => removeEventListener('oops', show);
  }, []);
  // Global UI click sound (data-sound overrides), respects mute.
  useEffect(() => {
    let last = 0;
    const onDown = (e) => {
      const el = e.target.closest?.('button, [role="button"], a[href]');
      if (!el || el.disabled || el.dataset?.sound === 'none' || el.hasAttribute('data-silent')) return;
      const now = Date.now(); if (now - last < 50) return; last = now;
      audio.unlock();
      const kind = el.dataset?.sound;
      if (kind === 'back') audio.uiBack();
      else if (kind === 'select') audio.uiSelect();
      else if (kind === 'coin') audio.coin();
      else if (kind === 'pop') audio.pop();
      else audio.uiClick();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);
  // Lock page scroll behind full-screen games (no scroll chaining).
  useEffect(() => {
    document.body.classList.toggle('gz-lock', inGame);
    document.body.classList.toggle('gz-in-game', hideChrome);
    return () => document.body.classList.remove('gz-lock', 'gz-in-game');
  }, [inGame, hideChrome]);
  // No text selection / image drag anywhere in the game UI: block
  // Ctrl/Cmd+A outside editable fields, and native image drags.
  useEffect(() => {
    const editable = (el) => el?.closest?.('input, textarea, select, [contenteditable="true"]');
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !editable(e.target)) e.preventDefault();
    };
    const onDrag = (e) => { if (e.target?.tagName === 'IMG') e.preventDefault(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('dragstart', onDrag);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('dragstart', onDrag);
    };
  }, []);
  useEffect(() => {
    const onHash = () => {
      const r = parseHash();
      if (r.join) { setPendingJoin(r.join); return; }
      if (r.lobby) { setGameId(r.lobby); setPage('lobby'); return; }
      if (r.page) { setHomeView(r.view); setPage('home'); }
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  // Invite link (#join/CODE): join once signed in, land in that game's lobby/match.
  useEffect(() => {
    if (!user || !pendingJoin || joinTried.current === pendingJoin) return;
    joinTried.current = pendingJoin;
    const code = pendingJoin;
    setPendingJoin(null); setHash('');
    (async () => {
      setBusy(`Joining room ${code}`);
      try {
        await party.joinRoom(user, code);
        if (roomId && roomId !== code) await party.leaveRoom(user, roomId);
        setRoomId(code);
        audio.success();
        // room watcher routes to lobby/match once the room loads
      } catch (e) { party.fail(e); } finally { setBusy(''); }
    })();
  }, [user?.uid, pendingJoin]); // eslint-disable-line
  useEffect(() => (user
    ? party.watchInvites(user.uid, (l) => setInvites(l.filter((i) => Date.now() - i.at < 3600000)))
    : undefined), [user?.uid]);
  useEffect(() => (roomId
    ? party.watchRoom(roomId, (r) => { setRoom(r); if (!r) setRoomId(null); })
    : setRoom(null)), [roomId]);
  // When a room loads (join/invite/host), show its game lobby or match.
  useEffect(() => {
    if (!room) return;
    setGameId(room.gameId);
    setPage((p) => (p === 'play' || p === 'local' ? p : isOnlineGame(room.gameId) && room.status !== 'lobby' ? 'match' : 'lobby'));
  }, [room?.id]); // eslint-disable-line
  // Presence heartbeat
  useEffect(() => {
    if (!user) return;
    const beat = () => party.setPresence(user.uid, { online: true, playing: playing ? room.gameId : null });
    const bye = () => party.setPresence(user.uid, { online: false, playing: null });
    beat();
    const t = setInterval(() => !document.hidden && beat(), 300000);
    addEventListener('pagehide', bye);
    return () => { clearInterval(t); removeEventListener('pagehide', bye); };
  }, [user?.uid, playing, room?.gameId]);
  useEffect(() => {
    if (!popup || playing) return;
    audio.playHover();
    if (document.hidden && window.Notification?.permission === 'granted') {
      try { new Notification(`${popup.fromName} invited you`, { body: gameById(popup.gameId)?.name || GAMES[popup.gameId]?.name, tag: popup.id }); } catch { /* mobile */ }
    }
  }, [popup?.id, popup?.at, playing]);

  // ---- navigation ----
  const rememberList = (id) => {
    listMemory.current = { scrollY: window.scrollY, view: homeView, gameId: id };
  };
  const backToGamesList = () => {
    const mem = listMemory.current;
    setSocial(false); setLocal(null); setMiniId(null);
    setHomeView('games'); setPage('home'); setHash('games');
    setHighlightId(mem.gameId);
    // restore exact scroll after the grid renders
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const card = mem.gameId && document.getElementById(`game-card-${mem.gameId}`);
      if (mem.scrollY > 0) window.scrollTo({ top: mem.scrollY });
      else card?.scrollIntoView({ block: 'center' });
      setTimeout(() => setHighlightId(null), 2200);
    }));
  };
  const goHome = () => {
    setSocial(false); setLocal(null); setMiniId(null); setSearchQuery('');
    setHomeView('welcome'); setPage('home'); setHash('');
    window.scrollTo({ top: 0 });
  };
  const goGames = () => {
    setSocial(false); setLocal(null); setMiniId(null);
    setHomeView('games'); setPage('home'); setHash('games');
  };
  const go = (p) => {
    if (p === 'match' && room) { setGameId(room.gameId); setPage(isOnlineGame(room.gameId) ? 'match' : 'lobby'); return; }
    if (p === 'profile') { setSocial(false); setPage('profile'); return; }
    if (p === 'home') goHome(); else goGames();
  };
  const openLobby = useCallback((id) => {
    audio.unlock(); prefetchGame(id);
    listMemory.current = { scrollY: window.scrollY, view: homeView, gameId: id };
    setSocial(false); setMiniId(null); setGameId(id); setPage('lobby'); setHash(id);
    window.scrollTo({ top: 0 });
  }, [homeView]);
  const playNow = useCallback((id) => {
    audio.unlock(); prefetchGame(id);
    listMemory.current = { scrollY: window.scrollY, view: homeView, gameId: id };
    setSocial(false); setGameId(id); setMiniId(null);
    if (isOnlineGame(id)) {
      // same-device party play for online games
      const size = 2;
      const members = Array.from({ length: size }, (_, i) => ({ uid: `p${i}`, name: `Player ${i + 1}` }));
      const fresh = () => GAMES[id].init(size, 16);
      setLocal({ gameId: id, size, members, status: 'playing', state: fresh(), fresh });
      setPage('local');
    } else {
      setLocal(null); setPage('play');
    }
    setHash(id);
    window.scrollTo({ top: 0 });
  }, [homeView]);
  const leaveRoom = async () => {
    if (roomId) { try { await party.leaveRoom(user, roomId); } catch (e) { party.fail(e); } }
    setRoomId(null); setRoom(null);
  };
  const leaveToList = async () => { await leaveRoom(); backToGamesList(); };
  const host = async (id) => {
    setBusy('Creating your room');
    try {
      if (roomId) await party.leaveRoom(user, roomId);
      const g = gameById(id);
      const code = await party.createLobby(user, id, Math.min(g?.max || 4, 6));
      setRoomId(code); setGameId(id); setPage('lobby');
      audio.success();
    } catch (e) { party.fail(e); } finally { setBusy(''); }
  };
  const joinCode = async (code) => {
    setBusy(`Joining room ${code}`);
    try {
      await party.joinRoom(user, code);
      if (roomId && roomId !== code) await party.leaveRoom(user, roomId);
      setRoomId(code);
      audio.success();
    } catch (e) { party.fail(e); } finally { setBusy(''); }
  };
  const localActions = {
    start: () => setLocal((l) => ({ ...l, status: 'playing', state: l.fresh() })),
    move: (i) => setLocal((l) => {
      const state = GAMES[l.gameId].move(l.state, i);
      return state ? { ...l, state, status: state.winner === null ? 'playing' : 'over' } : l;
    }),
  };
  const invite = async (friend, gid) => {
    try {
      let id = roomId; let game = room?.gameId;
      if (!id) {
        game = gid;
        id = await party.createLobby(user, game, Math.min(gameById(game)?.max || 4, 6));
        setRoomId(id); setGameId(game); setPage('lobby');
      }
      await party.sendInvite(user, friend.id, id, game, !!friend.playing);
      return true;
    } catch (e) { party.fail(e); return false; }
  };
  const accept = async (inv) => {
    setBusy(`Joining ${inv.fromName}`); setSocial(false);
    try {
      await party.joinRoom(user, inv.roomId);
      if (roomId && roomId !== inv.roomId) await party.leaveRoom(user, roomId);
      setRoomId(inv.roomId);
    } catch (e) { party.fail(e); }
    party.dropInvite(inv.id); setBusy('');
  };
  const openSocial = (tab) => {
    window.Notification?.requestPermission?.();
    setSocial(typeof tab === 'string' ? tab : 'friends');
  };

  if (user === undefined) return <div className="page center"><h2>Loading GAMEZ…</h2></div>;
  if (!user) return <Login onLogin={() => login().catch(party.fail)} onLoginSuccess={() => {}} />;

  const game = gameById(gameId);
  const ArenaGame = ARENA_GAMES[gameId];
  const LocalGame = LOCAL_GAMES[gameId];
  const mini = minis?.map(normalizeMini).find((m) => m.id === miniId);

  const stage = (content) => (
    <div className="gz-stage">
      <div className="gz-stage-bg" style={{ backgroundImage: `url('${game?.bg || 'images/games/home-bg.jpg'}')` }} />
      <div className="gz-stage-shade" />
      {content}
    </div>
  );

  return (
    <>
      <div className="shell">
        {!hideChrome && (
          <Navbar user={user} page={page === 'lobby' ? 'games' : page} homeView={homeView} social={social} room={room}
            invites={invites} searchQuery={searchQuery}
            onSearchChange={(q) => { setSearchQuery(q); if (q.trim() && page !== 'home') goGames(); }}
            onGoHome={goHome} onGoGames={goGames} onGo={go} onOpenSocial={openSocial}
            onLogout={() => { party.setPresence(user.uid, { online: false }); setRoomId(null); logout(); }} />
        )}
        <div className="view">
          {page === 'match' && room ? (
            <Match user={user} room={room} onInvite={openSocial} onLeave={leaveToList} />
          ) : page === 'local' && local ? (
            <Match user={user} room={local} local={localActions} onLeave={backToGamesList} />
          ) : page === 'lobby' && game ? (
            <Lobby game={game} user={user} room={room && room.gameId === game.id ? room : null} busy={busy}
              onBack={backToGamesList}
              onPlayNow={() => playNow(game.id)}
              onHost={() => host(game.id)}
              onJoinCode={joinCode}
              onStartOnline={() => setPage('match')}
              onLeaveRoom={async () => { await leaveRoom(); }} />
          ) : page === 'play' && game ? (
            stage(
              mini ? (
                <div className="gz-local">
                  <button type="button" className="gz-btn ghost small gz-back" data-sound="back" onClick={() => setMiniId(null)}>
                    <ArrowLeft size={16} /> Mini Games
                  </button>
                  <h2 className="gz-game-title">{(() => { const I = mini.Icon || Gamepad2; return <I size={26} />; })()} {mini.name}</h2>
                  {(() => { const M = mini.Component; return <M key={miniId} />; })()}
                </div>
              ) : game.id === 'minis' ? (
                <div className="gz-local">
                  <button type="button" className="gz-btn ghost small gz-back" data-sound="back" onClick={backToGamesList}>
                    <ArrowLeft size={16} /> Games list
                  </button>
                  <h2 className="gz-game-title"><Dices size={28} /> Mini Games</h2>
                  <p style={{ color: 'var(--muted)', margin: 0 }}>Local Multiplayer — quick same-device games, pass &amp; play!</p>
                  {!minis ? <p style={{ color: 'var(--muted)' }}>Loading Mini Games…</p> : (
                    <div className="gz-minis-grid">
                      {minis.map(normalizeMini).map(({ id, name, Icon: MiniIcon }) => {
                        return (
                          <button key={id} type="button" className="gz-mini-card" data-sound="select"
                            onPointerEnter={() => prefetchGame(id)} onFocus={() => prefetchGame(id)}
                            onClick={() => (ARENA_GAMES[id] ? playNow(id) : setMiniId(id))}>
                            <img src={gameById(id)?.bg || game.bg} alt="" loading="lazy" draggable={false} />
                            <span><MiniIcon size={20} /> {name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : ArenaGame ? (
                <Suspense fallback={<div className="gz-local"><h2>Loading {game.name}…</h2></div>}>
                  <ArenaGame key={game.id} user={user} onHome={backToGamesList} />
                </Suspense>
              ) : LocalGame ? (
                <div className="gz-local">
                  <button type="button" className="gz-btn ghost small gz-back" data-sound="back" onClick={backToGamesList}>
                    <ArrowLeft size={16} /> Games list
                  </button>
                  <h2 className="gz-game-title">{(() => { const I = gameIcon(game); return <I size={26} />; })()} {game.name}</h2>
                  <Suspense fallback={<p style={{ color: 'var(--muted)' }}>Loading {game.name}…</p>}>
                    <LocalGame key={game.id} user={user} onHome={backToGamesList} />
                  </Suspense>
                </div>
              ) : null
            )
          ) : page === 'profile' ? (
            <div className="page center">
              <div className="panel">
                {user.photo && <img className="me" src={user.photo} alt="" referrerPolicy="no-referrer" draggable={false} />}
                <h2>{user.name}</h2><p>{user.email}</p>
                <button type="button" className="gz-btn ghost" data-sound="back" onClick={backToGamesList}>
                  <ArrowLeft size={16} /> Games list
                </button>
              </div>
            </div>
          ) : (
            <Home user={user} viewMode={homeView} onViewChange={setHomeView} searchQuery={searchQuery}
              onPlay={playNow} onHost={openLobby} onPrefetch={prefetchGame} onNavigate={openSocial} highlightId={highlightId} />
          )}
        </div>
      </div>

      {social && (
        <Social user={user} start={social} invites={invites} onClose={() => setSocial(false)}
          onInvite={invite} onAccept={accept} onDecline={(i) => party.dropInvite(i.id)} />
      )}
      {popup && !social && !inGame && (
        <div className={playing ? 'pop quiet' : 'pop'} role="alert">
          <p><b>{popup.fromName}</b> invited you to {gameById(popup.gameId)?.name || GAMES[popup.gameId]?.name}</p>
          <button className="cta" onClick={() => accept(popup)}>Join</button>
          <button onClick={() => party.dropInvite(popup.id)}>Decline</button>
        </div>
      )}
      {!hideChrome && (
        <button type="button" className="gz-sound-fab" data-sound="none"
          aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={muted}
          onClick={() => { const m = audio.toggleMuted(); setMutedUi(m); if (!m) { audio.unlock(); audio.uiSelect(); } }}>
          {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
        </button>
      )}
      {busy && <div className="loading" role="status"><i /><b>{busy}</b></div>}
      {note && <div className="note">{note}</div>}
    </>
  );
}
