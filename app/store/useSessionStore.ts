import { create } from 'zustand';

import { normalizeDegrees } from '../utils/math';
import { smoothCircularDegrees } from '../utils/smoothing';

export type ConnectionStatus = 'connecting' | 'connected' | 'offline';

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
}

export interface UserIdentity {
  avatar: string;
  color: string;
  name: string;
}

interface SessionStore {
  userId: string;
  myIdentity: UserIdentity;
  sessionId: string | null;
  trackingEnabled: boolean;
  permissionGranted: boolean | null;
  connectionStatus: ConnectionStatus;
  myLocation: LocationSnapshot | null;
  myHeading: number;
  smoothedHeading: number;
  remoteUsers: Record<string, UserSnapshot>;
  targetUserId: string | null;
  arrowRotation: number;
  distanceMeters: number | null;
  errorMessage: string | null;

  setSessionId: (sessionId: string | null) => void;
  setTrackingEnabled: (value: boolean) => void;
  setPermissionGranted: (value: boolean | null) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setMyLocation: (value: LocationSnapshot | null) => void;
  setHeading: (rawHeading: number, smoothHeading: number) => void;
  setRemoteUsers: (value: Record<string, UserSnapshot>) => void;
  setTargetUserId: (value: string | null) => void;
  setArrowTarget: (
    rawRotation: number,
    distanceMeters: number,
    targetUserId: string,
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

const initialUserId = createUserId();
const initialIdentity = createIdentity(initialUserId);

export const useSessionStore = create<SessionStore>((set) => ({
  userId: initialUserId,
  myIdentity: initialIdentity,
  sessionId: null,
  trackingEnabled: false,
  permissionGranted: null,
  connectionStatus: 'connecting',
  myLocation: null,
  myHeading: 0,
  smoothedHeading: 0,
  remoteUsers: {},
  targetUserId: null,
  arrowRotation: 0,
  distanceMeters: null,
  errorMessage: null,

  setSessionId: (sessionId) => set({ sessionId }),

  setTrackingEnabled: (trackingEnabled) => set({ trackingEnabled }),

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
