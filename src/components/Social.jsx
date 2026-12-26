import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, writeBatch, query, limit } from 'firebase/firestore';
import { db } from '../firebase.js';
import { isOnline, fail } from '../party.js';
import { GAMES } from '../games/registry.js';
import './Social.css';

const TAB_LABELS = {
  friends: 'Friends',
  requests: 'Requests',
  add: 'Add',
};

export default function Social({ user, invites, onClose, onInvite, onAccept, onDecline, start = 'friends' }) {
  const [people, setPeople] = useState({});
  const [found, setFound] = useState([]);
  const [ids, setIds] = useState({ friends: [], incomingRequests: [], sentRequests: [] });
  const [tab, setTab] = useState(start);
  const [q, setQ] = useState('');
  const [sent, setSent] = useState({});
  const [gameId, setGameId] = useState('croc');

  useEffect(() => {
    const subs = ['friends', 'incomingRequests', 'sentRequests'].map((k) =>
      onSnapshot(
        collection(db, 'users', user.uid, k),
        (s) => setIds((p) => ({ ...p, [k]: s.docs.map((d) => d.id) })),
        fail,
      ),
    );
    return () => subs.forEach((u) => u());
  }, [user.uid]);

  const wanted = [...new Set([...ids.friends, ...ids.incomingRequests])].sort().join();
  useEffect(() => {
    const subs = wanted
      .split(',')
      .filter(Boolean)
      .map((id) =>
        onSnapshot(
          doc(db, 'users', id),
          (d) => setPeople((p) => ({ ...p, [id]: { ...d.data(), id } })),
          fail,
        ),
      );
    return () => subs.forEach((u) => u());
  }, [wanted]);

  useEffect(() => {
    if (tab !== 'add') return undefined;
    return onSnapshot(
      query(collection(db, 'users'), limit(200)),
      (s) => setFound(s.docs.map((d) => ({ ...d.data(), id: d.id }))),
      fail,
    );
  }, [tab]);

  const ref = (a, k, b) => doc(db, 'users', a, k, b);
  const batch = (fn) => {
    const b = writeBatch(db);
    fn(b);
    b.commit().catch(fail);
  };
  const add = (id) =>
    batch((b) => {
      b.set(ref(user.uid, 'sentRequests', id), {});
      b.set(ref(id, 'incomingRequests', user.uid), {});
    });
  const answer = (id, ok) =>
    batch((b) => {
      b.delete(ref(user.uid, 'incomingRequests', id));
      b.delete(ref(id, 'sentRequests', user.uid));
      if (ok) {
        b.set(ref(user.uid, 'friends', id), {});
        b.set(ref(id, 'friends', user.uid), {});
      }
    });
  const remove = (id) =>
    batch((b) => {
      b.delete(ref(user.uid, 'friends', id));
      b.delete(ref(id, 'friends', user.uid));
    });

  const has = (k, p) => ids[k].includes(p.id);
  const pool =
    tab === 'add'
      ? found.filter(
          (p) =>
            p.id !== user.uid &&
            !has('friends', p) &&
            !has('incomingRequests', p) &&
            (p.name || '').toLowerCase().includes(q.trim().toLowerCase()),
        )
      : (tab === 'friends' ? ids.friends : ids.incomingRequests)
          .map((id) => people[id])
          .filter(Boolean)
          .filter((p) => (p.name || '').toLowerCase().includes(q.toLowerCase()));

  const list = [...pool].sort((a, b) => isOnline(b) - isOnline(a));
  const status = (p) =>
    !isOnline(p)
      ? ['off', 'Offline']
      : p.playing
        ? ['busy', `In match: ${GAMES[p.playing]?.name || p.playing}`]
        : ['on', 'Online'];

  const invite = async (p) => {
    if (await onInvite(p, gameId)) setSent((s) => ({ ...s, [p.id]: true }));
  };

  return (
    <div className="fn-shade" onClick={onClose}>
      <aside className="fn-social" onClick={(e) => e.stopPropagation()} aria-label="Party">
        <header className="fn-head">
  <div className="fn-head-left">
    <h2>PARTY</h2>
    <span className="fn-count">{list.length}</span>
  </div>
  <button type="button" className="fn-btn ghost" onClick={onClose} aria-label="Close">
    Close
  </button>
</header>

        {invites?.length > 0 && (
          <div className="fn-invites">
            {invites.map((i) => (
              <div key={i.id} className="fn-row alert">
                <div className="fn-meta">
                  <b>{i.fromName || 'Player'}</b>
                  <small>{GAMES[i.gameId]?.name || i.gameId}</small>
                </div>
                <div className="fn-actions">
                  <button type="button" className="fn-btn cyan" onClick={() => onAccept(i)}>
                    Join
                  </button>
                  <button type="button" className="fn-btn ghost" onClick={() => onDecline(i)}>
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <nav className="fn-tabs" aria-label="Tabs">
          {['friends', 'requests', 'add'].map((t) => (
            <button
              key={t}
              type="button"
              className={tab === t ? 'active' : ''}
              onClick={() => setTab(t)}
            >
              {TAB_LABELS[t]}
              {t === 'requests' && ids.incomingRequests.length > 0 ? ` (${ids.incomingRequests.length})` : ''}
            </button>
          ))}
        </nav>

        <div className="fn-controls">
          <input
            placeholder="Search players"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search players"
          />
          {tab === 'friends' && (
            <select value={gameId} onChange={(e) => setGameId(e.target.value)} aria-label="Game">
              {Object.entries(GAMES).map(([k, g]) => (
                <option key={k} value={k}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="fn-list">
          {!list.length && (
            <p className="fn-empty">
              {tab === 'friends'
                ? 'No friends yet. Open Add to send a request.'
                : tab === 'add'
                  ? 'No other players found.'
                  : 'No pending requests.'}
            </p>
          )}

          {list.map((p) => {
            const [c, label] = status(p);
            const isSent = !!sent[p.id];
            const isReqSent = has('sentRequests', p);
            return (
              <div key={p.id} className={`fn-row ${c}`}>
                {p.photo ? (
                  <img className="fn-av" src={p.photo} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <span className="fn-av">{(p.name || 'P')[0]}</span>
                )}

                <div className="fn-meta">
                  <b>{p.name || 'Player'}</b>
                  <small>{label}</small>
                </div>

                <div className="fn-actions">
                  {tab === 'friends' && (
                    <>
                      <button
                        type="button"
                        className={`fn-btn ${isSent ? 'done' : 'gold'}`}
                        onClick={() => invite(p)}
                      >
                        {isSent ? 'Sent again' : c === 'busy' ? 'Silent invite' : 'Invite'}
                      </button>
                      <button
                        type="button"
                        className="fn-btn ghost"
                        onClick={() => remove(p.id)}
                        aria-label="Remove friend"
                      >
                        Remove
                      </button>
                    </>
                  )}

                  {tab === 'requests' && (
                    <>
                      <button type="button" className="fn-btn cyan" onClick={() => answer(p.id, true)}>
                        Accept
                      </button>
                      <button type="button" className="fn-btn ghost" onClick={() => answer(p.id, false)}>
                        Decline
                      </button>
                    </>
                  )}

                  {tab === 'add' && (
                    <button
                      type="button"
                      className={`fn-btn ${isReqSent ? 'done' : 'cyan'}`}
                      disabled={isReqSent}
                      onClick={() => add(p.id)}
                    >
                      {isReqSent ? 'Requested' : 'Add friend'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}