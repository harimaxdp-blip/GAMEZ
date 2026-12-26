import { useEffect, useRef, useState } from 'react';
import { CrocodileScene } from '../game/CrocodileScene.js';
import { audio } from '../game/audio.js';
import { GAMES } from '../games';
import * as party from '../party';
import './Match.css';

function Croc({ state, onPress }) {
  const host = useRef(null), scene = useRef(null), press = useRef(onPress);
  press.current = onPress;
  useEffect(() => {
    scene.current = new CrocodileScene(host.current, { onPress: (i) => press.current(i), onHover: () => {} });
    return () => scene.current.dispose();
  }, []);
  useEffect(() => {
    const sc = scene.current;
    if (state.evt?.bite) {
      sc.bite(state.evt.tooth); audio.playChomp();
      const t = setTimeout(() => { sc.locked = false; sc.biteAt = 0; sc.setTeeth(state.teeth, []); }, 1600);
      return () => clearTimeout(t);
    }
    sc.setTeeth(state.teeth, state.pressed);
  }, [state.evt?.id]);
  return <div ref={host} className="croc-view" />;
}

export default function Match({ user, room, local, onInvite, onLeave }) {
  const [text, setText] = useState('');
  const game = GAMES[room.gameId], s = room.state, isHost = local || room.host === user.uid;
  const need = room.size || game.max, mine = local || room.members[s?.turn]?.uid === user.uid;
  const move = (i) => { if (!mine) return; audio.unlock(); if (local) local.move(i); else party.playMove(user, room, i).catch(party.fail); };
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
        {room.status === 'lobby' && <><p>Party code <strong>{room.id}</strong></p>{start}</>}
        {room.status === 'over' && <><h1>{s.winner < 0 ? 'Draw' : `${room.members[s.winner]?.name} wins!`}</h1>{start}</>}
        {room.status === 'playing' && <>
          <p className="who">{!local && mine ? 'Your turn — tap now' : `${room.members[s.turn]?.name} is playing`}</p>
          {game.kind === 'croc' && <Croc state={s} onPress={move} />}
          {game.kind === 'grid' && <div className="board" style={{ '--w': game.w }}>{s.board.map((v, i) => <button key={i} onClick={() => move(i)}>{v ? (room.gameId === 'xox' ? 'XO' : ['🔴', '🟡'])[v - 1] : ''}</button>)}</div>}
          {game.kind === 'memory' && <><div className="board" style={{ '--w': 4 }}>{s.cards.map((c, i) => <button key={i} onClick={() => move(i)}>{s.open.includes(i) || s.done.includes(i) ? c : '?'}</button>)}</div><p>{s.scores.map((v, i) => `${room.members[i]?.name}: ${v}`).join('  ')}</p></>}
          {game.kind === 'rps' && <div className="picks">{['🪨', '📄', '✂️'].map((t, i) => <button key={t} disabled={!mine} onClick={() => move(i)}>{t}</button>)}</div>}
        </>}
      </main>
      {!local && <form className="chat" onSubmit={chat}>
        <div>{room.chat.slice(-4).map((c, i) => <p key={i}><b>{c.name}:</b> {c.text}</p>)}</div>
        <input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} placeholder="Message your party" />
      </form>}
    </div>
  );
}
