import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, writeBatch, query, limit } from 'firebase/firestore';
import { db } from '../shared/firebase.js';
import { isOnline, fail } from '../shared/party.js';
import { GAMES } from '../shared/partyGames.js';
import { GAME_REGISTRY, gameById } from './registry.js';
import { X } from 'lucide-react';

export default function Social({ user, invites, onClose, onInvite, onAccept, onDecline, start = 'friends' }) {
  const [people, setPeople] = useState({}), [found, setFound] = useState([]), [ids, setIds] = useState({ friends: [], incomingRequests: [], sentRequests: [] });
  const [tab, setTab] = useState(start), [q, setQ] = useState(''), [sent, setSent] = useState({}), [gameId, setGameId] = useState('croc');

  useEffect(() => {
    const subs = [...['friends', 'incomingRequests', 'sentRequests'].map((k) => onSnapshot(collection(db, 'users', user.uid, k), (s) => setIds((p) => ({ ...p, [k]: s.docs.map((d) => d.id) })), fail))];
    return () => subs.forEach((u) => u());
  }, [user.uid]);

  // read only friends and requesters, never the whole users collection
  const wanted = [...new Set([...ids.friends, ...ids.incomingRequests])].sort().join();
  useEffect(() => {
    const subs = wanted.split(',').filter(Boolean).map((id) => onSnapshot(doc(db, 'users', id), (d) => setPeople((p) => ({ ...p, [id]: { ...d.data(), id } })), fail));
    return () => subs.forEach((u) => u());
  }, [wanted]);
  // Add tab: every signed-in player, updating live
  useEffect(() => {
    if (tab !== 'add') return;
    return onSnapshot(query(collection(db, 'users'), limit(200)), (s) => setFound(s.docs.map((d) => ({ ...d.data(), id: d.id }))), fail);
  }, [tab]);

  const ref = (a, k, b) => doc(db, 'users', a, k, b);
  const batch = (fn) => { const b = writeBatch(db); fn(b); b.commit().catch(fail); };
  const add = (id) => batch((b) => { b.set(ref(user.uid, 'sentRequests', id), {}); b.set(ref(id, 'incomingRequests', user.uid), {}); });
  const answer = (id, ok) => batch((b) => {
    b.delete(ref(user.uid, 'incomingRequests', id)); b.delete(ref(id, 'sentRequests', user.uid));
    if (ok) { b.set(ref(user.uid, 'friends', id), {}); b.set(ref(id, 'friends', user.uid), {}); }
  });
  const remove = (id) => batch((b) => { b.delete(ref(user.uid, 'friends', id)); b.delete(ref(id, 'friends', user.uid)); });

  const has = (k, p) => ids[k].includes(p.id);
  const pool = tab === 'add' ? found.filter((p) => p.id !== user.uid && !has('friends', p) && !has('incomingRequests', p) && (p.name || '').toLowerCase().includes(q.trim().toLowerCase()))
    : (tab === 'friends' ? ids.friends : ids.incomingRequests).map((id) => people[id]).filter(Boolean)
      .filter((p) => (p.name || '').toLowerCase().includes(q.toLowerCase()));
  const list = [...pool].sort((a, b) => isOnline(b) - isOnline(a));
  const status = (p) => !isOnline(p) ? ['off', 'Offline'] : p.playing ? ['busy', `In match: ${gameById(p.playing)?.name || p.playing}`] : ['on', 'Online'];
  const invite = async (p) => { if (await onInvite(p, gameId)) setSent((s) => ({ ...s, [p.id]: true })); };

  return (
    <div className="shade" onClick={onClose}>
      <aside className="social" onClick={(e) => e.stopPropagation()}>
        <header><h2>Party</h2><button onClick={onClose} aria-label="Close"><X size={18} /></button></header>
        {invites.map((i) => <div key={i.id} className="row"><p><b>{i.fromName}</b><small>{gameById(i.gameId)?.name || GAMES[i.gameId]?.name}</small></p><button className="cta" onClick={() => onAccept(i)}>Join</button><button onClick={() => onDecline(i)} aria-label="Decline invite"><X size={16} /></button></div>)}
        <nav>{['friends', 'requests', 'add'].map((t) => <button key={t} className={tab === t ? 'sel' : ''} onClick={() => setTab(t)}>{t}{t === 'requests' && ids.incomingRequests.length ? ` (${ids.incomingRequests.length})` : ''}</button>)}</nav>
        <input placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} />
        {tab === 'friends' && <select value={gameId} onChange={(e) => setGameId(e.target.value)} aria-label="Game to invite to">{GAME_REGISTRY.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}
        <div className="list">
          {!list.length && <p>{tab === 'friends' ? 'Friends illa. "add" tab-la request anuppunga.' : tab === 'add' ? 'Innum vera players sign in pannala.' : 'Yaarum illa.'}</p>}
          {list.map((p) => { const [c, label] = status(p); return (
            <div key={p.id} className={`row ${c}`}>
              {p.photo ? <img className="av" src={p.photo} alt="" referrerPolicy="no-referrer" draggable={false} /> : <span className="av">{(p.name || 'P')[0]}</span>}<p><b>{p.name || 'Player'}</b><small>{label}</small></p>
              {tab === 'friends' && <><button className="cta" onClick={() => invite(p)}>{sent[p.id] ? 'Sent, again?' : c === 'busy' ? 'Silent invite' : 'Invite'}</button><button onClick={() => remove(p.id)} aria-label="Remove friend"><X size={16} /></button></>}
              {tab === 'requests' && <><button className="cta" onClick={() => answer(p.id, true)}>Accept</button><button onClick={() => answer(p.id, false)} aria-label="Decline request"><X size={16} /></button></>}
              {tab === 'add' && <button disabled={has('sentRequests', p)} onClick={() => add(p.id)}>{has('sentRequests', p) ? 'Requested' : 'Add friend'}</button>}
            </div>); })}
        </div>
      </aside>
    </div>
  );
}
