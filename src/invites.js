import {
  doc,
  setDoc,
  addDoc,
  updateDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./firebase"; // உங்க firebase export path

export async function syncUserProfile(user) {
  if (!user?.uid) return;
  await setDoc(
    doc(db, "users", user.uid),
    {
      uid: user.uid,
      name: user.name || user.displayName || "Player",
      email: user.email || "",
      photo: user.photo || user.photoURL || "",
      online: true,
      lastSeen: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function setUserOnlineStatus(uid, online) {
  if (!uid) return;
  await setDoc(
    doc(db, "users", uid),
    { online, lastSeen: serverTimestamp() },
    { merge: true }
  );
}

export async function sendGameInvite({
  fromUser,
  toFriend,
  gameId,
  gameName,
  roomId,
}) {
  if (!fromUser?.uid || !toFriend?.id) return;

  const resolvedRoomId =
    roomId || `${gameId}_${fromUser.uid.slice(0, 6)}_${Date.now().toString(36)}`;

  return addDoc(collection(db, "gameInvites"), {
    fromUid: fromUser.uid,
    fromName: fromUser.name || fromUser.email || "Player",
    fromPhoto: fromUser.photo || "",
    toUid: toFriend.id,
    toName: toFriend.name || toFriend.email || "Player",
    gameId,
    gameName,
    roomId: resolvedRoomId,
    status: "pending", // "pending" | "accepted" | "declined"
    createdAt: serverTimestamp(),
  });
}

export async function respondGameInvite(inviteId, status) {
  if (!inviteId) return;
  await updateDoc(doc(db, "gameInvites", inviteId), {
    status,
    respondedAt: serverTimestamp(),
  });
}

export function listenIncomingInvites(uid, callback) {
  if (!uid) return () => {};
  const q = query(
    collection(db, "gameInvites"),
    where("toUid", "==", uid),
    where("status", "==", "pending")
  );
  return onSnapshot(q, (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(list);
  });
}