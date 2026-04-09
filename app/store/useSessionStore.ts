import { create } from 'zustand';

import { normalizeDegrees } from '../utils/math';
import { smoothCircularDegrees } from '../utils/smoothing';

export type ConnectionStatus = 'connecting' | 'connected' | 'offline';
export type AccuracyMode = 1 | 2 | 3 | 4 | 5;
export type CompassViewMode = 'focus' | 'group';

export interface LocationSnapshot {
  lat: number;
  lng: number;
  timestamp: number;
}

export interface UserSnapshot {
  lat: number;
  lng: number;
  heading: number;
  avatar: string;
  color: string;
  name: string;
  isSharing: boolean;
  lastUpdated: number;
  accuracyMode: AccuracyMode;
}

export interface UserIdentity {
  avatar: string;
  color: string;
  name: string;
}

export interface LocalOverride {
  avatar?: string;
  name?: string;
}

interface SessionStore {
  userId: string;
  myIdentity: UserIdentity;
  sessionId: string | null;
  trackingEnabled: boolean;
  accuracyMode: AccuracyMode;
  viewMode: CompassViewMode;
  permissionGranted: boolean | null;
  connectionStatus: ConnectionStatus;
  myLocation: LocationSnapshot | null;
  myHeading: number;
  smoothedHeading: number;
  remoteUsers: Record<string, UserSnapshot>;
  localOverrides: Record<string, LocalOverride>;
  targetUserId: string | null;
  arrowRotation: number;
  distanceMeters: number | null;
  errorMessage: string | null;

  setSessionId: (sessionId: string | null) => void;
  setTrackingEnabled: (value: boolean) => void;
  setAccuracyMode: (value: number) => void;
  setViewMode: (value: CompassViewMode) => void;
  updateMyIdentity: (value: Partial<UserIdentity>) => void;
  setLocalOverride: (userId: string, value: LocalOverride) => void;
  clearLocalOverride: (userId: string) => void;
  setPermissionGranted: (value: boolean | null) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setMyLocation: (value: LocationSnapshot | null) => void;
  setHeading: (rawHeading: number, smoothHeading: number) => void;
  setRemoteUsers: (value: Record<string, UserSnapshot>) => void;
  setTargetUserId: (value: string | null) => void;
  setArrowTarget: (
    rawRotation: number,
    distanceMeters: number,
    targetUserId: string | null,
    alpha?: number
  ) => void;
  clearTarget: () => void;
  setErrorMessage: (value: string | null) => void;
  leaveSession: () => void;
}

const createUserId = (): string =>
  `u_${Math.random().toString(36).slice(2, 10).toUpperCase()}`;

const AVATARS = ['🧭', '🛰️', '🚗', '🛴', '🚴', '🏃', '🧑‍🚀', '🦊'];
const GLOW_COLORS = [
  '#22d3ee',
  '#34d399',
  '#f59e0b',
  '#fb7185',
  '#a78bfa',
  '#60a5fa',
  '#f97316',
  '#2dd4bf'
];
const NAME_PREFIXES = [
  'North',
  'Atlas',
  'Trail',
  'Orbit',
  'Echo',
  'Glide',
  'Drift',
  'Pulse'
];

const hashString = (value: string): number => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
};

const createIdentity = (userId: string): UserIdentity => {
  const hash = hashString(userId);
  const avatar = AVATARS[hash % AVATARS.length] ?? '🧭';
  const color = GLOW_COLORS[hash % GLOW_COLORS.length] ?? '#22d3ee';
  const namePrefix = NAME_PREFIXES[hash % NAME_PREFIXES.length] ?? 'Trail';
  const name = `${namePrefix} ${(hash % 89) + 10}`;

  return {
    avatar,
    color,
    name
  };
};

const sanitizeText = (value: string | undefined): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const clampAccuracyMode = (value: number): AccuracyMode => {
  if (!Number.isFinite(value)) {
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

const initialUserId = createUserId();
const initialIdentity = createIdentity(initialUserId);

export const useSessionStore = create<SessionStore>((set) => ({
  userId: initialUserId,
  myIdentity: initialIdentity,
  sessionId: null,
  trackingEnabled: false,
  accuracyMode: 3,
  viewMode: 'focus',
  permissionGranted: null,
  connectionStatus: 'connecting',
  myLocation: null,
  myHeading: 0,
  smoothedHeading: 0,
  remoteUsers: {},
  localOverrides: {},
  targetUserId: null,
  arrowRotation: 0,
  distanceMeters: null,
  errorMessage: null,

  setSessionId: (sessionId) => set({ sessionId }),

  setTrackingEnabled: (trackingEnabled) => set({ trackingEnabled }),

  setAccuracyMode: (value) => set({ accuracyMode: clampAccuracyMode(value) }),

  setViewMode: (viewMode) => set({ viewMode }),

  updateMyIdentity: (value) =>
    set((state) => {
      const nextName = sanitizeText(value.name);
      const nextAvatar = sanitizeText(value.avatar);

      return {
        myIdentity: {
          avatar: nextAvatar ?? state.myIdentity.avatar,
          color: value.color ?? state.myIdentity.color,
          name: nextName ?? state.myIdentity.name
        }
      };
    }),

  setLocalOverride: (userId, value) =>
    set((state) => {
      const avatar = sanitizeText(value.avatar);
      const name = sanitizeText(value.name);

      if (!avatar && !name) {
        const { [userId]: _ignored, ...rest } = state.localOverrides;
        return { localOverrides: rest };
      }

      return {
        localOverrides: {
          ...state.localOverrides,
          [userId]: {
            ...(avatar ? { avatar } : {}),
            ...(name ? { name } : {})
          }
        }
      };
    }),

  clearLocalOverride: (userId) =>
    set((state) => {
      const { [userId]: _ignored, ...rest } = state.localOverrides;
      return { localOverrides: rest };
    }),

  setPermissionGranted: (permissionGranted) => set({ permissionGranted }),

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),

  setMyLocation: (myLocation) => set({ myLocation }),

  setHeading: (rawHeading, smoothHeading) =>
    set({
      myHeading: normalizeDegrees(rawHeading),
      smoothedHeading: normalizeDegrees(smoothHeading)
    }),

  setRemoteUsers: (remoteUsers) => set({ remoteUsers }),

  setTargetUserId: (targetUserId) => set({ targetUserId }),

  setArrowTarget: (rawRotation, distanceMeters, targetUserId, alpha = 0.2) =>
    set((state) => ({
      arrowRotation: smoothCircularDegrees(
        state.arrowRotation,
        normalizeDegrees(rawRotation),
        alpha
      ),
      distanceMeters,
      targetUserId
    })),

  clearTarget: () => set({ distanceMeters: null, targetUserId: null }),

  setErrorMessage: (errorMessage) => set({ errorMessage }),

  leaveSession: () =>
    set({
      sessionId: null,
      trackingEnabled: false,
      accuracyMode: 3,
      viewMode: 'focus',
      permissionGranted: null,
      connectionStatus: 'connecting',
      myLocation: null,
      myHeading: 0,
      smoothedHeading: 0,
      remoteUsers: {},
      targetUserId: null,
      arrowRotation: 0,
      distanceMeters: null,
      errorMessage: null
    })
}));
