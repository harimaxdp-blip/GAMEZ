import { auth, provider, db } from "./firebase.js";
import { signInWithPopup, signOut, onAuthStateChanged } from "firebase/auth";
import { doc, setDoc, deleteField, serverTimestamp } from "firebase/firestore";

const format = (u) => u && { uid: u.uid, name: u.displayName || "Player", email: u.email || "", photo: u.photoURL || "" };

// only what friends need to see; old unused fields are removed
const sync = (u) => setDoc(doc(db, "users", u.uid), {
  name: u.name, nameLower: u.name.toLowerCase(), photo: u.photo, online: true, lastSeen: serverTimestamp(),
  email: deleteField(), provider: deleteField(), lastLogin: deleteField(), uid: deleteField(),
}, { merge: true }).catch(console.warn);

export const login = () => signInWithPopup(auth, provider);
export const logout = () => signOut(auth);
export const onUserChange = (cb) => onAuthStateChanged(auth, (u) => { const p = format(u); if (p) sync(p); cb(p); });
