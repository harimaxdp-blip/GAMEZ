import { useEffect, useState } from "react";
import { Menu, Bell } from "lucide-react";
import Login from "./pages/Login.jsx";
import Home from "./pages/Home.jsx";
import Match from "./pages/Match.jsx";
import Dino from "./pages/Dino.jsx";
import Cards from "./pages/Cards.jsx";
import RunGame from "./pages/RunGame.jsx";
import { MINIS } from "./pages/Minis.jsx";
import Social from "./components/Social.jsx";
import { login, logout, onUserChange } from "./auth.js";
import * as party from "./party.js";
import { GAMES } from "./games.js";
import { audio } from "./game/audio.js";

export default function App() {
  const [user, setUser] = useState(undefined);
  const [page, setPage] = useState("home");
  const [roomId, setRoomId] = useState(null);
  const [room, setRoom] = useState(null);
  const [invites, setInvites] = useState([]);
  const [social, setSocial] = useState(false);
  const [mode, setMode] = useState(null);
  const [local, setLocal] = useState(null);
  const [menu, setMenu] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const playing = room?.status === "playing";
  const popup = invites[0];

  useEffect(() => onUserChange(setUser), []);
  useEffect(() => { if (user) party.cleanup(user.uid).catch(console.warn); }, [user?.uid]);
  useEffect(() => {
    const show = (e) => { setNote(e.detail); setTimeout(() => setNote(""), 5000); };
    addEventListener("oops", show);
    return () => removeEventListener("oops", show);
  }, []);
  useEffect(() => (user ? party.watchInvites(user.uid, (l) => setInvites(l.filter((i) => Date.now() - i.at < 3600000))) : undefined), [user?.uid]);
  useEffect(() => (roomId ? party.watchRoom(roomId, (r) => { setRoom(r); if (!r) setRoomId(null); }) : setRoom(null)), [roomId]);

  // heartbeat: friends see online / in match
  useEffect(() => {
    if (!user) return;
    const beat = () => party.setPresence(user.uid, { online: true, playing: playing ? room.gameId : null });
    const bye = () => party.setPresence(user.uid, { online: false, playing: null });
    beat();
    const t = setInterval(() => !document.hidden && beat(), 300000);
    addEventListener("pagehide", bye);
    let last = Date.now();
    const back = () => { if (!document.hidden && Date.now() - last > 60000) { last = Date.now(); beat(); } };
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(t); removeEventListener("pagehide", bye); document.removeEventListener("visibilitychange", back); };
  }, [user?.uid, playing, room?.gameId]);

  // no sound, popup or notification while you are in a match
  useEffect(() => {
    if (!popup || playing) return;
    audio.playHover();
    if (document.hidden && window.Notification?.permission === "granted") {
      try { new Notification(`${popup.fromName} invited you`, { body: GAMES[popup.gameId]?.name, tag: popup.id }); } catch { /* mobile browsers */ }
    }
  }, [popup?.id, popup?.at]);

  const leave = () => {
    if (roomId) party.leaveRoom(user, roomId).catch(party.fail);
    setRoomId(null); setRoom(null); setPage("home");
  };
  const go = (p) => { setMenu(false); setSocial(false); setLocal(null); setPage(p); };
  const open = (id) => { audio.unlock(); setMenu(false); setLocal(null); if (GAMES[id]) { setMode({ id, size: 2, teeth: 16, code: "" }); setPage("mode"); } else setPage(id); };
  const host = async () => {
    setBusy("Creating your party"); try { if (roomId) await party.leaveRoom(user, roomId); setRoomId(await party.createRoom(user, mode.id, mode.size, mode.teeth)); setPage("match"); } catch (e) { party.fail(e); } finally { setBusy(""); }
  };
  const join = async () => {
    const id = mode.code.trim().toUpperCase();
    if (!id) return;
    setBusy("Joining party");
    try { await party.joinRoom(user, id); if (roomId && roomId !== id) await party.leaveRoom(user, roomId); setRoomId(id); setPage("match"); } catch (e) { party.fail(e); } finally { setBusy(""); }
  };
  const playLocal = () => {
    const members = Array.from({ length: mode.size }, (_, i) => ({ uid: `p${i}`, name: `Player ${i + 1}` }));
    const fresh = () => GAMES[mode.id].init(mode.size, mode.teeth);
    setLocal({ gameId: mode.id, size: mode.size, members, status: "playing", state: fresh(), fresh });
    setPage("local");
  };
  const localActions = {
    start: () => setLocal((l) => ({ ...l, status: "playing", state: l.fresh() })),
    move: (i) => setLocal((l) => { const state = GAMES[l.gameId].move(l.state, i); return state ? { ...l, state, status: state.winner === null ? "playing" : "over" } : l; }),
  };
  const invite = async (friend, gameId) => {
    try {
      let id = roomId, game = room?.gameId;
      if (!id) { game = gameId; id = await party.createRoom(user, game); setRoomId(id); setPage("match"); }
      await party.sendInvite(user, friend.id, id, game, !!friend.playing);
      return true;
    } catch (e) { party.fail(e); return false; }
  };
  const accept = async (inv) => {
    setBusy(`Joining ${inv.fromName}`); setSocial(false);
    try {
      await party.joinRoom(user, inv.roomId);
      if (roomId && roomId !== inv.roomId) await party.leaveRoom(user, roomId);
      setRoomId(inv.roomId); setPage("match"); setSocial(false);
    } catch (e) { party.fail(e); }
    party.dropInvite(inv.id);
    setBusy("");
  };
  const openSocial = (tab) => { setMenu(false); window.Notification?.requestPermission?.(); setSocial(typeof tab === "string" ? tab : "friends"); };

  if (user === undefined) return <div className="page center"><h2>Loading</h2></div>;
  if (!user) return <Login onLogin={() => login().catch(party.fail)} onLoginSuccess={() => {}} />;

  const mini = [["dino", "", "Dino Run", Dino], ["cards", "", "Colour Cards", Cards], ["run", "", "Metro Dash", RunGame], ...MINIS].find((m) => m[0] === page);
  const Mini = mini?.[3];

  return (
    <>
      <div className="shell">
      <div className="nav">
        <button className="burger" onClick={() => setMenu(!menu)} aria-label="Menu" aria-expanded={menu}><Menu /></button>
        <button className="brand" onClick={() => go("home")}>Party Games</button>
        <div className={menu ? "links open" : "links"}>
          <button onClick={() => go("home")}>Home</button>
          <button onClick={() => openSocial("friends")}>Friends</button>
          {room && <button onClick={() => go("match")}>My lobby</button>}
          <button onClick={() => go("profile")}>Profile</button>
          <button onClick={() => { party.setPresence(user.uid, { online: false }); setMenu(false); setRoomId(null); logout(); }}>Log out</button>
        </div>
        <button className="bell" onClick={() => openSocial("friends")} aria-label="Invites"><Bell />{invites.length > 0 && <i>{invites.length}</i>}</button>
      </div>
      <div className="view">
        {page === "match" && room ? <Match user={user} room={room} onInvite={openSocial} onLeave={leave} />
          : page === "local" && local ? <Match user={user} room={local} local={localActions} onLeave={() => go("home")} />
          : page === "mode" && mode ? <div className="page center"><div className="panel">
              <h2>{GAMES[mode.id].name}</h2>
              <label>Players <select value={mode.size} onChange={(e) => setMode({ ...mode, size: +e.target.value })}>{Array.from({ length: GAMES[mode.id].max - 1 }, (_, i) => <option key={i} value={i + 2}>{i + 2}</option>)}</select></label>
              {mode.id === "croc" && <label>Teeth {mode.teeth}<input type="range" min="6" max="24" value={mode.teeth} onChange={(e) => setMode({ ...mode, teeth: +e.target.value })} /></label>}
              <h3>Online multiplayer</h3>
              <button className="cta" onClick={host}>Host game</button>
              <div className="join"><input placeholder="Party code" value={mode.code} maxLength={6} onChange={(e) => setMode({ ...mode, code: e.target.value })} /><button onClick={join}>Join</button></div>
              {invites.filter((i) => i.gameId === mode.id).map((i) => <button key={i.id} className="cta" onClick={() => accept(i)}>Join {i.fromName}</button>)}
              <h3>Local multiplayer</h3>
              <button onClick={playLocal}>Play on this device</button>
            </div></div>
          : Mini ? <div className="page center"><h2>{mini[2]}</h2><p>Local play on this device</p><Mini key={page} user={user} onHome={() => go("home")} /></div>
          : page === "profile" ? <div className="page center"><div className="panel">{user.photo && <img className="me" src={user.photo} alt="" referrerPolicy="no-referrer" />}<h2>{user.name}</h2><p>{user.email}</p></div></div>
          : <div className="page"><Home onPlay={open} /></div>}
      </div>
      </div>
      {social && <Social user={user} start={social} invites={invites} onClose={() => setSocial(false)} onInvite={invite} onAccept={accept} onDecline={(i) => party.dropInvite(i.id)} />}
      {popup && !social && (
        <div className={playing ? "pop quiet" : "pop"} role="alert"><p><b>{popup.fromName}</b> invited you to {GAMES[popup.gameId]?.name}</p><button className="cta" onClick={() => accept(popup)}>Join</button><button onClick={() => party.dropInvite(popup.id)}>Decline</button></div>
      )}
      {busy && <div className="loading" role="status"><i /><b>{busy}</b></div>}
      {note && <div className="note">{note}</div>}
    </>
  );
}
