import { onValue } from 'firebase/database';

import { AccuracyMode, UserSnapshot } from '../store/useSessionStore';
import { getSessionUsersRef, writeUserState } from './firebase';

export const SYNC_DEBOUNCE_MS = 300;
export const SYNC_MAX_WAIT_MS = 1_200;
export const STALE_WINDOW_MS = 15_000;
export const STALE_OPACITY_WINDOW_MS = 10_000;

export type SessionUsersMap = Record<string, UserSnapshot>;

interface UserPublisher {
  publish: (payload: UserSnapshot) => void;
  flushNow: () => Promise<void>;
  cancel: () => void;
}

const toAccuracyMode = (value: unknown): AccuracyMode => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 3;
  }

  const rounded = Math.round(value);
  if (rounded <= 1) {
    return 1;
  }
  if (rounded >= 5) {
    return 5;
  }

  return rounded as AccuracyMode;
};

const isUserSnapshot = (
  value: Partial<UserSnapshot> | undefined
): value is UserSnapshot => {
  if (!value) {
    return false;
  }

  return (
    Number.isFinite(value.lat) &&
    Number.isFinite(value.lng) &&
    Number.isFinite(value.heading) &&
    Number.isFinite(value.lastUpdated)
  );
};

const toSnapshot = (
  value: Partial<UserSnapshot> | undefined
): UserSnapshot | null => {
  if (!isUserSnapshot(value)) {
    return null;
  }

  return {
    lat: value.lat,
    lng: value.lng,
    heading: value.heading,
    lastUpdated: value.lastUpdated,
    avatar: typeof value.avatar === 'string' && value.avatar.length > 0 ? value.avatar : '🧭',
    color: typeof value.color === 'string' && value.color.length > 0 ? value.color : '#22d3ee',
    name:
      typeof value.name === 'string' && value.name.trim().length > 0
        ? value.name
        : 'Compass User',
    isSharing: typeof value.isSharing === 'boolean' ? value.isSharing : true,
    accuracyMode: toAccuracyMode(value.accuracyMode)
  };
};

export const listenToSessionUsers = (
  sessionId: string,
  onUsers: (users: SessionUsersMap) => void,
  onError?: (message: string) => void
): (() => void) => {
  const usersRef = getSessionUsersRef(sessionId);

  if (!usersRef) {
    onUsers({});
    onError?.(
      'Firebase is not configured. Add EXPO_PUBLIC_FIREBASE_* values to enable syncing.'
    );
    return () => undefined;
  }

  const unsubscribe = onValue(
    usersRef,
    (snapshot) => {
      const rawUsers = (snapshot.val() ?? {}) as Record<string, Partial<UserSnapshot>>;
      const parsedUsers: SessionUsersMap = {};

      Object.entries(rawUsers).forEach(([userId, rawUser]) => {
        const parsed = toSnapshot(rawUser);
        if (!parsed) {
          return;
        }

        parsedUsers[userId] = parsed;
      });

      onUsers(parsedUsers);
    },
    (error) => {
      onError?.(error.message);
    }
  );

  return () => {
    unsubscribe();
  };
};

export const createDebouncedUserPublisher = (
  sessionId: string,
  userId: string,
  onWriteError?: (message: string) => void
): UserPublisher => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let maxWaitTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingPayload: UserSnapshot | null = null;

  const flush = async (): Promise<void> => {
    if (!pendingPayload) {
      return;
    }

    const payload = pendingPayload;
    pendingPayload = null;
    await writeUserState(sessionId, userId, payload);
  };

  const reportWriteError = (error: unknown): void => {
    const message =
      error instanceof Error
        ? error.message
        : 'Failed to publish location to Firebase.';
    onWriteError?.(message);
  };

  const clearTimers = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    if (maxWaitTimer) {
      clearTimeout(maxWaitTimer);
      maxWaitTimer = null;
    }
  };

  return {
    publish: (payload) => {
      pendingPayload = payload;

      if (timer) {
        clearTimeout(timer);
      }

      timer = setTimeout(() => {
        if (maxWaitTimer) {
          clearTimeout(maxWaitTimer);
          maxWaitTimer = null;
        }
        void flush().catch(reportWriteError);
        timer = null;
      }, SYNC_DEBOUNCE_MS);

      if (!maxWaitTimer) {
        maxWaitTimer = setTimeout(() => {
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
          void flush().catch(reportWriteError);
          maxWaitTimer = null;
        }, SYNC_MAX_WAIT_MS);
      }
    },

    flushNow: async () => {
      clearTimers();
      await flush();
    },

    cancel: () => {
      clearTimers();
      pendingPayload = null;
    }
  };
};
