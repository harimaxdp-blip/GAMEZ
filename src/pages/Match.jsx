import { useEffect, useRef, useState } from 'react';
import { CrocodileScene } from '../game/CrocodileScene.js';
import { audio } from '../game/audio.js';
import { GAMES } from '../games';
import * as party from '../party';
import VoiceChat from '../voice/VoiceChat.jsx';
import InvitePanel from '../components/InvitePanel.jsx';
import './Match.css';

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
    <div className={(live ? 'match live' : 'match') + (crocLive ? ' croc-full' : '')} style={{ '--p': colors[live ? s.turn : 0] }}>
      <header><button onClick={onLeave}>Leave</button><h2>{game.name}</h2>{local ? <span /> : <button onClick={onInvite}>Invite</button>}</header>
      <ul className="squad">
        {room.members.map((m, i) => (
          (!live || crocLive || s.turn === i) && <li key={live ? `t${i}` : m.uid} style={{ '--p': colors[i] }}>
            {m.photo ? <img src={m.photo} alt="" referrerPolicy="no-referrer" /> : <span>{m.name[0]}</span>}
            <b>{m.name}</b>{s?.lives && <small>{s.lives[i]} ♥</small>}{s?.board && <small>{(room.gameId === 'xox' ? ['X', 'O'] : ['🔴', '🟡'])[i]}</small>}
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
          {game.kind === 'grid' && <div className="board" style={{ '--w': game.w }}>{s.board.map((v, i) => <button key={i} onClick={() => move(i)}>{v ? (room.gameId === 'xox' ? 'XO' : ['🔴', '🟡'])[v - 1] : ''}</button>)}</div>}
          {game.kind === 'memory' && <><div className="board" style={{ '--w': 4 }}>{s.cards.map((c, i) => <button key={i} onClick={() => move(i)}>{s.open.includes(i) || s.done.includes(i) ? c : '?'}</button>)}</div><p>{s.scores.map((v, i) => `${room.members[i]?.name}: ${v}`).join('  ')}</p></>}
          {game.kind === 'rps' && <div className="picks">{['🪨', '📄', '✂️'].map((t, i) => <button key={t} disabled={!mine} onClick={() => move(i)}>{t}</button>)}</div>}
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
