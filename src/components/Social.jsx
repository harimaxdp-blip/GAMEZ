import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, writeBatch, query, orderBy, startAt, endAt, limit, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { isOnline, fail } from '../party';
import { GAMES } from '../games';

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
  useEffect(() => {
    const term = q.trim().toLowerCase();
    setFound([]);
    if (tab !== 'add' || term.length < 3) return;
    const t = setTimeout(() => getDocs(query(collection(db, 'users'), orderBy('nameLower'), startAt(term), endAt(term + '\uf8ff'), limit(8)))
      .then((s) => setFound(s.docs.map((d) => ({ ...d.data(), id: d.id })))).catch(fail), 700);
    return () => clearTimeout(t);
  }, [q, tab]);

  const ref = (a, k, b) => doc(db, 'users', a, k, b);
  const batch = (fn) => { const b = writeBatch(db); fn(b); b.commit().catch(fail); };
  const add = (id) => batch((b) => { b.set(ref(user.uid, 'sentRequests', id), {}); b.set(ref(id, 'incomingRequests', user.uid), {}); });
  const answer = (id, ok) => batch((b) => {
    b.delete(ref(user.uid, 'incomingRequests', id)); b.delete(ref(id, 'sentRequests', user.uid));
    if (ok) { b.set(ref(user.uid, 'friends', id), {}); b.set(ref(id, 'friends', user.uid), {}); }
  });
  const remove = (id) => batch((b) => { b.delete(ref(user.uid, 'friends', id)); b.delete(ref(id, 'friends', user.uid)); });

  const has = (k, p) => ids[k].includes(p.id);
  const pool = tab === 'add' ? found.filter((p) => p.id !== user.uid && !has('friends', p) && !has('incomingRequests', p))
    : (tab === 'friends' ? ids.friends : ids.incomingRequests).map((id) => people[id]).filter(Boolean)
      .filter((p) => (p.name || '').toLowerCase().includes(q.toLowerCase()));
  const list = [...pool].sort((a, b) => isOnline(b) - isOnline(a));
  const status = (p) => !isOnline(p) ? ['off', 'Offline'] : p.playing ? ['busy', `In match: ${GAMES[p.playing]?.name || p.playing}`] : ['on', 'Online'];
  const invite = async (p) => { if (await onInvite(p, gameId)) setSent((s) => ({ ...s, [p.id]: true })); };

  return (
    <div className="shade" onClick={onClose}>
      <aside className="social" onClick={(e) => e.stopPropagation()}>
        <header><h2>Party</h2><button onClick={onClose} aria-label="Close">✕</button></header>
        {invites.map((i) => <div key={i.id} className="row"><p><b>{i.fromName}</b><small>{GAMES[i.gameId]?.name}</small></p><button className="cta" onClick={() => onAccept(i)}>Join</button><button onClick={() => onDecline(i)}>✕</button></div>)}
        <nav>{['friends', 'requests', 'add'].map((t) => <button key={t} className={tab === t ? 'sel' : ''} onClick={() => setTab(t)}>{t}{t === 'requests' && ids.incomingRequests.length ? ` (${ids.incomingRequests.length})` : ''}</button>)}</nav>
        <input placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} />
        {tab === 'friends' && <select value={gameId} onChange={(e) => setGameId(e.target.value)} aria-label="Game to invite to">{Object.entries(GAMES).map(([k, g]) => <option key={k} value={k}>{g.name}</option>)}</select>}
        <div className="list">
          {!list.length && <p>{tab === 'friends' ? 'Friends illa. "add" tab-la request anuppunga.' : tab === 'add' ? 'Friend name-la first 3 letters type pannunga.' : 'Yaarum illa.'}</p>}
          {list.map((p) => { const [c, label] = status(p); return (
            <div key={p.id} className={`row ${c}`}>
              <p><b>{p.name || 'Player'}</b><small>{label}</small></p>
              {tab === 'friends' && <><button className="cta" onClick={() => invite(p)}>{sent[p.id] ? 'Sent, again?' : c === 'busy' ? 'Silent invite' : 'Invite'}</button><button onClick={() => remove(p.id)} aria-label="Remove friend">✕</button></>}
              {tab === 'requests' && <><button className="cta" onClick={() => answer(p.id, true)}>Accept</button><button onClick={() => answer(p.id, false)}>✕</button></>}
              {tab === 'add' && <button disabled={has('sentRequests', p)} onClick={() => add(p.id)}>{has('sentRequests', p) ? 'Requested' : 'Add friend'}</button>}
            </div>); })}
        </div>
      </aside>
    </div>
  );
}
