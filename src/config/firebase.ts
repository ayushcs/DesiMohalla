import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, signInAnonymously, type Auth } from "firebase/auth";
import { getDatabase, type Database } from "firebase/database";

export interface FirebaseServices {
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Database | null;
  configured: boolean;
}

export function initFirebase(): FirebaseServices {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  const databaseURL = import.meta.env.VITE_FIREBASE_DATABASE_URL as string | undefined;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;

  if (!apiKey || !databaseURL || !projectId) {
    return { app: null, auth: null, db: null, configured: false };
  }

  try {
    const app = initializeApp({
      apiKey,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL,
      projectId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID
    });
    const auth = getAuth(app);
    const db = getDatabase(app);
    return { app, auth, db, configured: true };
  } catch (err) {
    console.warn("Firebase initialization failed, falling back to solo mode:", err);
    return { app: null, auth: null, db: null, configured: false };
  }
}

export async function ensureAnonymousUser(auth: Auth | null): Promise<{ uid: string; authError?: string }> {
  const fallbackId =
    "local_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  if (!auth) return { uid: fallbackId, authError: "Auth not initialized" };

  try {
    if (auth.currentUser) return { uid: auth.currentUser.uid };
    const cred = await signInAnonymously(auth);
    return { uid: cred.user.uid };
  } catch (err) {
    const code = (err as { code?: string })?.code || String(err);
    console.error("Anonymous auth failed:", code, err);
    return { uid: fallbackId, authError: code };
  }
}
