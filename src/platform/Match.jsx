import { useEffect, useRef, useState } from 'react';
import { audio } from '../shared/audio.js';
import { GAMES } from '../shared/partyGames.js';
import * as party from '../shared/party.js';
import VoiceChat from '../shared/voice/VoiceChat.jsx';
import InvitePanel from './InvitePanel.jsx';
import { gameById } from './registry.js';
import { Heart, Hand, FileText, Scissors, Dog, Cat, Bird, Fish, Bug, Turtle, Rabbit, Squirrel } from 'lucide-react';
import './Match.css';

// Memory-card symbols come from game logic and may be emoji strings.
// Never render them raw: map each distinct symbol to a Lucide icon by its
// index in the known symbol set (stable per symbol), else by char code.
// Memory logic sends Lucide icon-name strings (MEMORY_SYMBOLS in
// games/memory/logic.js); map name -> component, never print the string.
// Emoji-code fallback covers rooms created by older builds.
const MEMORY_ICON_BY_NAME = { Dog, Cat, Squirrel, Rabbit, Bird, Fish, Turtle, Bug };
const MEMORY_ICONS = Object.values(MEMORY_ICON_BY_NAME);
const MEMORY_SYMBOL_CODES = [0x1F436, 0x1F431, 0x1F98A, 0x1F43C, 0x1F438, 0x1F981, 0x1F435, 0x1F419];
function MemorySymbol({ symbol }) {
  if (typeof symbol !== 'string' || !symbol) return null;
  const Named = MEMORY_ICON_BY_NAME[symbol];
  if (Named) return <Named size={34} aria-label={symbol} />;
  if (/^[\x20-\x7E]+$/.test(symbol)) return <span>{symbol}</span>; // plain text/letter stays text
  const known = MEMORY_SYMBOL_CODES.indexOf(symbol.codePointAt(0));
  const Icon = MEMORY_ICONS[known >= 0 ? known : (symbol.codePointAt(0) || 0) % MEMORY_ICONS.length];
  return <Icon size={34} aria-hidden="true" />;
}
const Disc = ({ player }) => (
  <span className={`gz-disc p${player}`} role="img" aria-label={player === 1 ? 'red disc' : 'yellow disc'} />
);

function Croc({ state, onPress, optimistic }) {
  const host = useRef(null), scene = useRef(null), press = useRef(onPress);
  const preview = useRef(null);
  const predicted = useRef(null);
  const biteTimer = useRef(null);
  const [unavailable, setUnavailable] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  press.current = onPress;
  preview.current = () => {
    audio.unlock();
    audio.playSuspense();
  };
  // three.js scene is a lazy chunk (prefetched from the game card), so it
  // never delays first paint of the platform.
  useEffect(() => {
    let dead = false;
    import('../games/croc/CrocodileScene.js')
      .then(({ CrocodileScene }) => {
        if (dead || !host.current) return;
        try {
          scene.current = new CrocodileScene(host.current, {
            onPress: (i) => press.current(i),
            onPressStart: () => preview.current?.(),
            onHover: () => {},
          });
          setSceneReady(true);
        } catch {
          setUnavailable(true);
        }
      })
      .catch(() => { if (!dead) setUnavailable(true); });
    return () => {
      dead = true;
      clearTimeout(biteTimer.current);
      scene.current?.dispose();
      scene.current = null;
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
  }, [state.evt?.id, optimistic, sceneReady]);
  return unavailable
    ? <div className="croc-view croc-unavailable">
        <b>3D view unavailable — use the teeth</b>
        <div className="croc-fallback-teeth">
          {Array.from({ length: state.teeth }, (_, i) => (
            <button key={i} disabled={state.pressed.includes(i)} onClick={() => { preview.current?.(); onPress(i); }}>{i + 1}</button>
          ))}
        </div>
      </div>
    : <div ref={host} className="croc-view" />;
}

export default function Match({ user, room, local, onInvite, onLeave }) {
  const [text, setText] = useState('');
  const game = GAMES[room.gameId];
  const [optimistic, setOptimistic] = useState(null);
  const movePending = useRef(false);
  const stateKey = (state) => state?.evt?.id ??
    `${state?.turn}:${state?.pressed?.join(',')}:${state?.lives?.join(',')}`;
  const s = optimistic && optimistic.baseKey === stateKey(room.state)
    ? optimistic.state
    : room.state;
  const need = room.size || game.max;
  const isHost = local || room.host === user.uid;
  const mine = local || room.members[s?.turn]?.uid === user.uid;

  useEffect(() => {
    if (optimistic && optimistic.baseKey !== stateKey(room.state)) {
      setOptimistic(null);
      movePending.current = false;
    }
  }, [room.state, optimistic]);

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
  const chat = (e) => { e.preventDefault(); if (text.trim()) party.sendChat(user, room.id, text.trim()).catch(party.fail); setText(''); };
  const start = <button className="cta" disabled={!isHost || room.members.length < need} onClick={() => (local ? local.start() : party.startMatch(room.id).catch(party.fail))}>
    {!isHost ? 'Waiting for host' : room.members.length < need ? `Waiting ${room.members.length}/${need}` : room.status === 'over' ? 'Play again' : 'Start match'}</button>;

  const colors = ['#ff3b4e', '#2f9bff', '#2fd46b', '#ffc414', '#b15cff', '#ff8a1f'];
  const live = room.status === 'playing';
  const crocLive = live && game.kind === 'croc';

  return (
    <div className={(live ? 'match live' : 'match') + (crocLive ? ' croc-full' : '')} style={{ '--p': colors[live ? s.turn : 0], backgroundImage: crocLive ? undefined : `url('${gameById(room.gameId)?.bg || ''}')` }}>
      <header><button onClick={onLeave}>Leave</button><h2>{game.name}</h2>{local ? <span /> : <button onClick={onInvite}>Invite</button>}</header>
      <ul className="squad">
        {room.members.map((m, i) => (
          (!live || crocLive || s.turn === i) && <li key={live ? `t${i}` : m.uid} style={{ '--p': colors[i] }}>
            {m.photo ? <img src={m.photo} alt="" referrerPolicy="no-referrer" draggable={false} /> : <span>{m.name[0]}</span>}
            <b>{m.name}</b>{s?.lives && <small className="gz-lives">{s.lives[i]} <Heart size={13} fill="currentColor" /></small>}{s?.board && <small>{room.gameId === 'xox' ? ['X', 'O'][i] : <Disc player={i + 1} />}</small>}
          </li>
        ))}
        {room.status === 'lobby' && room.members.length < need && <li><button className="slot" onClick={onInvite} aria-label="Invite friend">+</button></li>}
      </ul>
      <main>
        {room.status === 'lobby' && <><p>Party code <strong>{room.id}</strong></p>{start}
          {!local && room.id && <div className="match-panels">
            <InvitePanel user={user} roomId={room.id} gameId={room.gameId} gameName={game.name} />
            <VoiceChat roomId={room.id} user={user} />
          </div>}
        </>}
        {room.status === 'over' && <><h1>{s.winner < 0 ? 'Draw' : `${room.members[s.winner]?.name} wins!`}</h1>{start}</>}
        {room.status === 'playing' && <>
          <p className="who">{!local && mine ? 'Your turn — tap now' : `${room.members[s.turn]?.name} is playing`}</p>
          {game.kind === 'croc' && <Croc state={s} onPress={move} optimistic={!!optimistic && optimistic.baseKey === stateKey(room.state)} />}
          {game.kind === 'grid' && <div className="board" style={{ '--w': game.w }}>{s.board.map((v, i) => <button key={i} onClick={() => move(i)}>{v ? (room.gameId === 'xox' ? 'XO'[v - 1] : <Disc player={v} />) : ''}</button>)}</div>}
          {game.kind === 'memory' && <><div className="board" style={{ '--w': 4 }}>{s.cards.map((c, i) => <button key={i} onClick={() => move(i)}>{s.open.includes(i) || s.done.includes(i) ? <MemorySymbol symbol={c} /> : '?'}</button>)}</div><p>{s.scores.map((v, i) => `${room.members[i]?.name}: ${v}`).join('  ')}</p></>}
          {game.kind === 'rps' && <div className="picks">{[['Stone', Hand], ['Paper', FileText], ['Scissors', Scissors]].map(([label, Icon], i) => <button key={label} disabled={!mine} onClick={() => move(i)} aria-label={label}><Icon size={44} /><small>{label}</small></button>)}</div>}
        </>}
      </main>
      {!local && room.id && room.status !== 'lobby' && <VoiceChat roomId={room.id} user={user} compact />}
      {!local && <form className="chat" onSubmit={chat}>
        <div>{room.chat.slice(-4).map((c, i) => <p key={i}><b>{c.name}:</b> {c.text}</p>)}</div>
        <input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} placeholder="Message your party" />
      </form>}
    </div>
  );
}
