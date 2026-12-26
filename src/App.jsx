import { Suspense, lazy, useEffect, useRef, useState } from "react";
import Login from "./pages/Login.jsx";
import Home from "./pages/Home.jsx";
import Match from "./pages/Match.jsx";
import Dino from "./games/dino/Dino.jsx";
import Cards from "./games/colour-cards/Cards.jsx";
import RunGame from "./games/run-game/RunGame.jsx";
import { MINIS } from "./pages/Minis.jsx";
import Social from "./components/Social.jsx";
import GamezNavbar from "./components/GamezNavbar.jsx";
import { login, logout, onUserChange } from "./auth.js";
import * as party from "./party.js";
import { GAMES } from "./games/registry.js";
import { audio } from "./shared/audio.js";
import "./App.css";
import GameScreen from "./shared/GameScreen.jsx";

// New arena game pages (other builders own these files; lazy so the
// home bundle stays light). Each: default export ({ user, onHome }).
const NEW_GAMES = {
  rps: lazy(() => import("./games/rps/RpsArena.jsx")),
  runner: lazy(() => import("./games/runner/RunnerGame.jsx")),
  uno: lazy(() => import("./games/uno/UnoGame.jsx")),
  tug: lazy(() => import("./games/tug-of-war/TugGame.jsx")),
  math: lazy(() => import("./games/math-duel/MathDuel.jsx")),
  water: lazy(() => import("./games/water-fill/WaterFill.jsx")),
};
const NEW_GAME_NAMES = {
  rps: "RPS Arena", runner: "Metro Runner", uno: "UNO Arena",
  tug: "Tug of War", math: "Math Duel", water: "Water Fill",
};
// Hash routes: #rps #runner #uno #tug #math #water (+ #dino #cards
// #minis #games #home) and invite links #join/ROOMCODE.
function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, "");
  const join = h.match(/^join\/([A-Za-z0-9]{4,10})$/);
  if (join) return { join: join[1].toUpperCase() };
  if (NEW_GAMES[h] || ["dino", "cards", "run", "minis", "profile"].includes(h)) return { page: h };
  if (h === "games") return { page: "home", view: "games" };
  if (h === "home" || h === "") return { page: "home", view: "welcome" };
  return {};
}
const setHash = (h) => {
  const next = h ? `#${h}` : "";
  if (window.location.hash !== next) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${next}`);
  }
};

const ARENA_IDS = ['rps', 'runner', 'uno', 'tug', 'math', 'water'];

export default function App() {
  const [user, setUser] = useState(undefined);
  const [page, setPage] = useState(() => parseHash().page || "home");
  const [homeView, setHomeView] = useState(() => parseHash().view || "welcome");
  const [pendingJoin, setPendingJoin] = useState(() => parseHash().join || null);
  const [muted, setMutedUi] = useState(() => audio.isMuted());
  const joinTried = useRef("");
  const [searchQuery, setSearchQuery] = useState("");
  const [roomId, setRoomId] = useState(null);
  const [room, setRoom] = useState(null);
  const [invites, setInvites] = useState([]);
  const [social, setSocial] = useState(false);
  const [mode, setMode] = useState(null);
  const [local, setLocal] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const playing = room?.status === "playing";
  const popup = invites[0];

  useEffect(() => onUserChange(setUser), []);
  useEffect(() => {
    if (user) party.cleanup(user.uid).catch(console.warn);
  }, [user?.uid]);

  useEffect(() => {
    const show = (e) => {
      setNote(e.detail);
      setTimeout(() => setNote(""), 5000);
    };
    addEventListener("oops", show);
    return () => removeEventListener("oops", show);
  }, []);

  // Global UI sound: every button press clicks (data-sound="back|
  // select|coin|pop|none" overrides). Respects persisted mute.
  useEffect(() => {
    let last = 0;
    const onDown = (e) => {
      const el = e.target.closest?.('button, [role="button"], a[href]');
      if (!el || el.disabled || el.dataset?.sound === "none" || el.hasAttribute("data-silent")) return;
      const now = Date.now();
      if (now - last < 50) return;
      last = now;
      audio.unlock();
      const kind = el.dataset?.sound;
      if (kind === "back") audio.uiBack();
      else if (kind === "select") audio.uiSelect();
      else if (kind === "coin") audio.coin();
      else if (kind === "pop") audio.pop();
      else audio.uiClick();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  // Hash routing (back/forward + pasted invite links).
  useEffect(() => {
    const onHash = () => {
      const r = parseHash();
      if (r.join) { setPendingJoin(r.join); return; }
      if (r.page) {
        setSocial(false);
        setLocal(null);
        if (r.view) setHomeView(r.view);
        setPage(r.page);
      }
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  // Invite link (#join/CODE): join once signed in.
  useEffect(() => {
    if (!user || !pendingJoin || joinTried.current === pendingJoin) return;
    joinTried.current = pendingJoin;
    const code = pendingJoin;
    setPendingJoin(null);
    setHash("");
    (async () => {
      setBusy(`Joining party ${code}`);
      try {
        await party.joinRoom(user, code);
        if (roomId && roomId !== code) await party.leaveRoom(user, roomId);
        setRoomId(code);
        setPage("match");
        audio.success();
      } catch (e) {
        party.fail(e);
      } finally {
        setBusy("");
      }
    })();
  }, [user?.uid, pendingJoin]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () =>
      user
        ? party.watchInvites(user.uid, (l) =>
            setInvites(l.filter((i) => Date.now() - i.at < 3600000))
          )
        : undefined,
    [user?.uid]
  );

  useEffect(
    () =>
      roomId
        ? party.watchRoom(roomId, (r) => {
            setRoom(r);
            if (!r) setRoomId(null);
          })
        : setRoom(null),
    [roomId]
  );

  // heartbeat: friends see online / in match
  useEffect(() => {
    if (!user) return;
    const beat = () =>
      party.setPresence(user.uid, {
        online: true,
        playing: playing ? room.gameId : null,
      });
    const bye = () =>
      party.setPresence(user.uid, { online: false, playing: null });
    beat();
    const t = setInterval(() => !document.hidden && beat(), 300000);
    addEventListener("pagehide", bye);
    let last = Date.now();
    const back = () => {
      if (!document.hidden && Date.now() - last > 60000) {
        last = Date.now();
        beat();
      }
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(t);
      removeEventListener("pagehide", bye);
      document.removeEventListener("visibilitychange", back);
    };
  }, [user?.uid, playing, room?.gameId]);

  // no sound, popup or notification while you are in a match
  useEffect(() => {
    if (!popup || playing) return;
    audio.playHover();
    if (document.hidden && window.Notification?.permission === "granted") {
      try {
        new Notification(`${popup.fromName} invited you`, {
          body: GAMES[popup.gameId]?.name,
          tag: popup.id,
        });
      } catch {
        /* mobile browsers */
      }
    }
  }, [popup?.id, popup?.at, playing]);

  const leave = () => {
    if (roomId) party.leaveRoom(user, roomId).catch(party.fail);
    setRoomId(null);
    setRoom(null);
    setHomeView("welcome");
    setPage("home");
    setHash("");
  };

  const go = (p) => {
    setSocial(false);
    setLocal(null);
    if (p === "home") setHomeView("welcome");
    setPage(p);
    setHash(NEW_GAMES[p] || ["dino", "cards", "minis", "profile"].includes(p) ? p : "");
  };

  const goHome = () => {
    setSocial(false);
    setLocal(null);
    setSearchQuery("");
    setHomeView("welcome");
    setPage("home");
    setHash("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

const goGames = () => {
  setSocial(false);
  setLocal(null);
  setHomeView("games");
  setPage("home");
  setHash("games");
  window.scrollTo({ top: 0, behavior: "smooth" });
};

  const open = (id) => {
    audio.unlock();
    setLocal(null);
    setSocial(false);
    if (NEW_GAMES[id] || id === "minis") {
      // New arena pages win over the old mini/party ids (rps/tug/math).
      setPage(id);
      setHash(id);
      window.scrollTo({ top: 0 });
    } else if (GAMES[id]) {
      setMode({ id, size: 2, teeth: 16, code: "" });
      setPage("mode");
    } else {
      setPage(id);
      setHash(["dino", "cards", "run"].includes(id) ? id : "");
    }
  };

  const host = async () => {
    setBusy("Creating your party");
    try {
      if (roomId) await party.leaveRoom(user, roomId);
      setRoomId(
        await party.createRoom(user, mode.id, mode.size, mode.teeth)
      );
      setPage("match");
    } catch (e) {
      party.fail(e);
    } finally {
      setBusy("");
    }
  };

  const join = async () => {
    const id = mode.code.trim().toUpperCase();
    if (!id) return;
    setBusy("Joining party");
    try {
      await party.joinRoom(user, id);
      if (roomId && roomId !== id) await party.leaveRoom(user, roomId);
      setRoomId(id);
      setPage("match");
    } catch (e) {
      party.fail(e);
    } finally {
      setBusy("");
    }
  };

  const playLocal = () => {
    const members = Array.from({ length: mode.size }, (_, i) => ({
      uid: `p${i}`,
      name: `Player ${i + 1}`,
    }));
    const fresh = () => GAMES[mode.id].init(mode.size, mode.teeth);
    setLocal({
      gameId: mode.id,
      size: mode.size,
      members,
      status: "playing",
      state: fresh(),
      fresh,
    });
    setPage("local");
  };

  const localActions = {
    start: () =>
      setLocal((l) => ({ ...l, status: "playing", state: l.fresh() })),
    move: (i) =>
      setLocal((l) => {
        const state = GAMES[l.gameId].move(l.state, i);
        return state
          ? { ...l, state, status: state.winner === null ? "playing" : "over" }
          : l;
      }),
  };

  const invite = async (friend, gameId) => {
    try {
      let id = roomId;
      let game = room?.gameId;
      if (!id) {
        game = gameId;
        id = await party.createRoom(user, game);
        setRoomId(id);
        setPage("match");
      }
      await party.sendInvite(user, friend.id, id, game, !!friend.playing);
      return true;
    } catch (e) {
      party.fail(e);
      return false;
    }
  };

  const accept = async (inv) => {
    setBusy(`Joining ${inv.fromName}`);
    setSocial(false);
    try {
      await party.joinRoom(user, inv.roomId);
      if (roomId && roomId !== inv.roomId) await party.leaveRoom(user, roomId);
      setRoomId(inv.roomId);
      setPage("match");
    } catch (e) {
      party.fail(e);
    }
    party.dropInvite(inv.id);
    setBusy("");
  };

  const openSocial = (tab) => {
    window.Notification?.requestPermission?.();
    setSocial(typeof tab === "string" ? tab : "friends");
  };

  if (user === undefined) {
    return (
      <div className="page center">
        <h2>Loading</h2>
      </div>
    );
  }

  if (!user) {
    return (
      <Login
        onLogin={() => login().catch(party.fail)}
        onLoginSuccess={() => {}}
      />
    );
  }

  const mini = [
    ["dino", "", "Dino Run", Dino],
    ["cards", "", "Colour Cards", Cards],
    ["run", "", "Metro Dash", RunGame],
    ...MINIS,
  ].find((m) => m[0] === page);
  const Mini = mini?.[3];
  const activeCroc =
    (page === "match" && room?.status === "playing" && room.gameId === "croc") ||
    (page === "local" && local?.status === "playing" && local.gameId === "croc");

  const matchRoom = page === "match" ? room : page === "local" ? local : null;
  const isMatch = !!matchRoom && matchRoom.status !== "lobby";
  const gameId = isMatch ? matchRoom.gameId : Mini || ARENA_IDS.includes(page) ? page : null;

  return (
    <>
      <div className="shell">
        {!gameId && <GamezNavbar
          user={user}
          page={page}
          homeView={homeView}
          social={social}
          room={room}
          invites={invites}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onGoHome={goHome}
          onGoGames={goGames}
          onGo={go}
          onOpenSocial={openSocial}
          onLogout={() => {
            party.setPresence(user.uid, { online: false });
            setRoomId(null);
            logout();
          }}
        />}

        <div className="view">
          <GameScreen gameId={gameId} onExit={Mini ? goHome : null}>
          {page === "match" && room ? (
            <Match
              user={user}
              room={room}
              onInvite={openSocial}
              onLeave={leave}
            />
          ) : page === "local" && local ? (
            <Match
              user={user}
              room={local}
              local={localActions}
              onLeave={goHome}
            />
          ) : page === "mode" && mode ? (
            <div className="page center">
              <div className="panel">
                <h2>{GAMES[mode.id].name}</h2>
                <label>
                  Players
                  <select
                    value={mode.size}
                    onChange={(e) =>
                      setMode({ ...mode, size: +e.target.value })
                    }
                  >
                    {Array.from({ length: GAMES[mode.id].max - 1 }, (_, i) => (
                      <option key={i} value={i + 2}>
                        {i + 2}
                      </option>
                    ))}
                  </select>
                </label>
                {mode.id === "croc" && (
                  <label>
                    Teeth {mode.teeth}
                    <input
                      type="range"
                      min="6"
                      max="24"
                      value={mode.teeth}
                      onChange={(e) =>
                        setMode({ ...mode, teeth: +e.target.value })
                      }
                    />
                  </label>
                )}
                <h3>Online multiplayer</h3>
                <button className="cta" onClick={host}>
                  Host game
                </button>
                <div className="join">
                  <input
                    placeholder="Party code"
                    value={mode.code}
                    maxLength={6}
                    onChange={(e) =>
                      setMode({ ...mode, code: e.target.value })
                    }
                  />
                  <button onClick={join}>Join</button>
                </div>
                {invites
                  .filter((i) => i.gameId === mode.id)
                  .map((i) => (
                    <button
                      key={i.id}
                      className="cta"
                      onClick={() => accept(i)}
                    >
                      Join {i.fromName}
                    </button>
                  ))}
                <h3>Local multiplayer</h3>
                <button onClick={playLocal}>Play on this device</button>
              </div>
            </div>
          ) : NEW_GAMES[page] ? (
            <Suspense
              fallback={
                <div className="page center">
                  <h2>Loading {NEW_GAME_NAMES[page]}…</h2>
                </div>
              }
            >
              {(() => {
                const NewGame = NEW_GAMES[page];
                return <NewGame key={page} user={user} onHome={goHome} />;
              })()}
            </Suspense>
          ) : page === "minis" ? (
            <div className="page">
              <div className="arena-page">
                <h2 className="arena-title">🎲 Mini Games</h2>
                <p className="arena-sub">Quick local games on this device — pass &amp; play!</p>
                <div className="arena-grid" style={{ marginTop: 18 }}>
                  {MINIS.map(([id, emoji, name]) => (
                    <button
                      key={id}
                      type="button"
                      className="arena-card"
                      data-sound="select"
                      style={{ "--c": "#2fb9ff", "--g1": "#123a8f", "--g2": "#0a1440" }}
                      onClick={() => (NEW_GAMES[id] ? open(id) : (setPage(id), setHash("")))}
                    >
                      <span className="art" aria-hidden="true"><span className="emoji">{emoji || "🎮"}</span></span>
                      <span className="meta"><b>{name}</b><small>{NEW_GAMES[id] ? "New arena version" : "Local play"}</small>
                        <span className="play-row"><span className="play-pill">▶ PLAY</span></span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : Mini ? (
            <div className="page center">
              <h2>{mini[2]}</h2>
              <p>Local play on this device</p>
              <Mini key={page} user={user} onHome={goHome} />
            </div>
          ) : page === "profile" ? (
            <div className="page center">
              <div className="panel">
                {user.photo && (
                  <img
                    className="me"
                    src={user.photo}
                    alt=""
                    referrerPolicy="no-referrer"
                  />
                )}
                <h2>{user.name}</h2>
                <p>{user.email}</p>
              </div>
            </div>
          ) : (
            <div className="page">
              <Home
                user={user}
                viewMode={homeView}
                onViewChange={setHomeView}
                searchQuery={searchQuery}
                onPlay={open}
                onNavigate={openSocial}
              />
            </div>
          )}
          </GameScreen>
        </div>
      </div>

      {social && (
        <Social
          user={user}
          start={social}
          invites={invites}
          onClose={() => setSocial(false)}
          onInvite={invite}
          onAccept={accept}
          onDecline={(i) => party.dropInvite(i.id)}
        />
      )}

      {popup && !social && (
        <div className={playing ? "pop quiet" : "pop"} role="alert">
          <p>
            <b>{popup.fromName}</b> invited you to{" "}
            {GAMES[popup.gameId]?.name}
          </p>
          <button className="cta" onClick={() => accept(popup)}>
            Join
          </button>
          <button onClick={() => party.dropInvite(popup.id)}>Decline</button>
        </div>
      )}

      {!activeCroc && (
        <button
          type="button"
          className="gz-sound-fab"
          data-sound="none"
          aria-label={muted ? "Unmute sound" : "Mute sound"}
          aria-pressed={muted}
          title={muted ? "Sound off — tap to unmute" : "Sound on — tap to mute"}
          onClick={() => {
            const m = audio.toggleMuted();
            setMutedUi(m);
            if (!m) { audio.unlock(); audio.uiSelect(); }
          }}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      )}

      {busy && (
        <div className="loading" role="status">
          <i />
          <b>{busy}</b>
        </div>
      )}
      {note && <div className="note">{note}</div>}
    </>
  );
}