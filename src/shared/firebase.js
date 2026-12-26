import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDy2m-nRlFpvJSmNgWBugv3RSCeVeHCJLc",
  authDomain: "game-c1c71.firebaseapp.com",
  projectId: "game-c1c71",
  storageBucket: "game-c1c71.firebasestorage.app",
  messagingSenderId: "39743897690",
  appId: "1:39743897690:web:362503761d7f9d4cd35863"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const provider = new GoogleAuthProvider();
export const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });