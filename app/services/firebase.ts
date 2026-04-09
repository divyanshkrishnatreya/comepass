import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Database,
  DatabaseReference,
  getDatabase,
  onDisconnect,
  ref,
  remove,
  update
} from 'firebase/database';

import { UserSnapshot } from '../store/useSessionStore';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID
};

const hasFirebaseConfig = Object.values(firebaseConfig).every(
  (value) => typeof value === 'string' && value.length > 0
);

let firebaseApp: FirebaseApp | null = null;
let database: Database | null = null;

const getDatabaseInstance = (): Database | null => {
  if (!hasFirebaseConfig) {
    return null;
  }

  if (!firebaseApp) {
    firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    database = getDatabase(firebaseApp);
  }

  return database;
};

export const isFirebaseConfigured = hasFirebaseConfig;

interface DatabaseHealthResult {
  ok: boolean;
  reason?: string;
}

const buildDatabaseRootUrl = (): string | null => {
  const url = firebaseConfig.databaseURL;
  if (!url || typeof url !== 'string') {
    return null;
  }

  return url.replace(/\/+$/, '');
};

export const checkRealtimeDatabaseHealth = async (
  timeoutMs = 4_000
): Promise<DatabaseHealthResult> => {
  if (!hasFirebaseConfig) {
    return {
      ok: false,
      reason: 'Firebase is not configured.'
    };
  }

  const rootUrl = buildDatabaseRootUrl();
  if (!rootUrl) {
    return {
      ok: false,
      reason: 'Realtime Database URL is missing.'
    };
  }

  const probeUrl = `${rootUrl}/.json?shallow=true`;
  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => {
    controller?.abort();
  }, timeoutMs);

  try {
    const response = await fetch(probeUrl, {
      method: 'GET',
      signal: controller?.signal
    });
    const body = await response.text();

    if (response.ok) {
      return { ok: true };
    }

    if (body.includes('Permission denied')) {
      return { ok: true };
    }

    if (body.includes('404 Not Found')) {
      return {
        ok: false,
        reason:
          'Realtime Database instance not found for this URL. Create Realtime Database in Firebase console and copy its URL.'
      };
    }

    return {
      ok: false,
      reason: `Realtime Database probe failed (${response.status}).`
    };
  } catch {
    return {
      ok: false,
      reason: 'Could not reach Realtime Database URL.'
    };
  } finally {
    clearTimeout(timer);
  }
};

export const ensureSessionExists = async (sessionId: string): Promise<void> => {
  const db = getDatabaseInstance();
  if (!db) {
    return;
  }

  await update(ref(db, `sessions/${sessionId}`), {
    lastUpdated: Date.now()
  });
};

export const getSessionUsersRef = (
  sessionId: string
): DatabaseReference | null => {
  const db = getDatabaseInstance();
  if (!db) {
    return null;
  }

  return ref(db, `sessions/${sessionId}/users`);
};

export const writeUserState = async (
  sessionId: string,
  userId: string,
  payload: UserSnapshot
): Promise<void> => {
  const db = getDatabaseInstance();
  if (!db) {
    return;
  }

  await update(ref(db, `sessions/${sessionId}/users/${userId}`), payload);
  await update(ref(db, `sessions/${sessionId}`), {
    lastUpdated: Date.now()
  });
};

export const removeUserState = async (
  sessionId: string,
  userId: string
): Promise<void> => {
  const db = getDatabaseInstance();
  if (!db) {
    return;
  }

  await remove(ref(db, `sessions/${sessionId}/users/${userId}`));
};

export const registerDisconnectCleanup = (sessionId: string, userId: string): void => {
  const db = getDatabaseInstance();
  if (!db) {
    return;
  }

  const userRef = ref(db, `sessions/${sessionId}/users/${userId}`);
  void onDisconnect(userRef)
    .remove()
    .catch(() => undefined);
};
