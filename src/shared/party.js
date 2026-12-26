import { doc, collection, setDoc, deleteDoc, runTransaction, onSnapshot, query, where, getDocs, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase.js';
import { GAMES } from './partyGames.js';

export const fail = (e) => { console.error(e); window.dispatchEvent(new CustomEvent('oops', { detail: e.code === 'permission-denied' ? 'Firestore rules block pannudhu. firestore.rules publish pannunga.' : e.message })); };
const roomRef = (id) => doc(db, 'rooms', id);
const me = (u) => ({ uid: u.uid, name: u.name || 'Player', photo: u.photo || '' });

export async function createRoom(user, gameId, size = GAMES[gameId]?.max || 4, teeth = 16) {
  const id = Math.random().toString(36).slice(2, 8).toUpperCase();
  await setDoc(roomRef(id), { gameId, size, teeth, at: Date.now(), host: user.uid, members: [me(user)], status: 'lobby', state: null, chat: [] });
  return id;
}

// every room change goes through a transaction, so two players can't overwrite each other
const change = (id, fn) => runTransaction(db, async (t) => {
  const snap = await t.get(roomRef(id));
  if (!snap.exists()) throw new Error('Party close aayiduchu');
  const next = fn(snap.data());
  if (next === null) t.delete(roomRef(id)); else if (next) t.update(roomRef(id), next);
});

export const joinRoom = (user, id) => change(id, (r) => {
  if (r.members.some((m) => m.uid === user.uid)) return;
  if (r.status === 'playing') throw new Error('Match already start aayiduchu');
  if (r.members.length >= r.size) throw new Error('Party full');
  return { members: [...r.members, me(user)] };
});
export const leaveRoom = async (user, id) => {
  let closed = false;
  await change(id, (r) => {
  const members = r.members.filter((m) => m.uid !== user.uid);
  closed = !members.length;
  if (closed) return null;
  const next = { members, host: r.host === user.uid ? members[0].uid : r.host };
  // leaving mid-match ends that match
  if (r.status === 'playing') Object.assign(next, { status: 'lobby', state: null, chat: [] });
  return next;
  });
  if (!closed) return;
  // party is gone, so take back its pending invites
  const sent = await getDocs(query(collection(db, 'invites'), where('fromUid', '==', user.uid)));
  await Promise.all(sent.docs.filter((d) => d.data().roomId === id).map((d) => deleteDoc(d.ref)));
};
export const startMatch = (id) => change(id, (r) => ({ status: 'playing', chat: [], state: GAMES[r.gameId].init(r.members.length, r.teeth) }));
// Move writes are transactional: the turn and state are validated again
// inside Firestore so rapid taps or stale clients cannot double-move.
export const playMove = (user, room, i) => runTransaction(db, async (t) => {
  const snap = await t.get(roomRef(room.id));
  if (!snap.exists()) return;
  const live = snap.data();
  if (live.status !== 'playing' || !live.state) return;
  const seat = live.members.findIndex((m) => m.uid === user.uid);
  if (seat < 0 || seat !== live.state.turn) return;
  const state = GAMES[live.gameId].move(live.state, i);
  if (!state) return;
  t.update(roomRef(room.id), state.winner === null ? { state } : { state, status: 'over', chat: [] });
});
export const sendChat = (user, id, text) => change(id, (r) => ({ chat: [...r.chat, { name: user.name, text }].slice(-20) }));
export const watchRoom = (id, cb) => onSnapshot(roomRef(id), (s) => cb(s.exists() ? { id, ...s.data() } : null), fail);

// one invite doc per sender+receiver: re-inviting replaces it, answering deletes it
export const sendInvite = (user, to, roomId, gameId, silent) => setDoc(doc(db, 'invites', `${user.uid}_${to}`), {
  fromUid: user.uid, fromName: user.name || 'Player', toUid: to, roomId, gameId, silent, at: Date.now(), createdAt: serverTimestamp(),
});
export const dropInvite = (id) => deleteDoc(doc(db, 'invites', id)).catch(fail);
export const watchInvites = (uid, cb) => onSnapshot(query(collection(db, 'invites'), where('toUid', '==', uid)),
  (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), fail);

export const setPresence = (uid, data) => setDoc(doc(db, 'users', uid), { ...data, lastSeen: serverTimestamp() }, { merge: true }).catch(fail);
export const isOnline = (p) => !!p.online && Date.now() - (p.lastSeen?.toMillis?.() ?? Date.now()) < 660000;

// free plan has no auto-delete (TTL), so each player clears their own leftovers at login
export async function cleanup(uid) {
  const old = Date.now() - 6 * 3600000;
  const find = (c, field) => getDocs(query(collection(db, c), where(field, '==', uid)));
  const [rooms, sent, got] = await Promise.all([find('rooms', 'host'), find('invites', 'fromUid'), find('invites', 'toUid')]);
  const stale = [...rooms.docs, ...sent.docs, ...got.docs].filter((d) => (d.data().at || 0) < old);
  await Promise.all(stale.map((d) => deleteDoc(d.ref)));
}

// Host lobby for ANY game (even ones whose online gameplay sync is not
// built yet): real Firestore room + invite link + member list.
export const createLobby = (user, gameId, size = 4) => createRoom(user, gameId, size);
export const setRoomStatus = (id, status) => change(id, () => ({ status }));
