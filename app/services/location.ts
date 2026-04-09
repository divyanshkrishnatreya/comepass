import * as Location from 'expo-location';

import { AccuracyMode } from '../store/useSessionStore';
import { calculateDistanceMeters } from '../utils/math';

export interface LocationPoint {
  lat: number;
  lng: number;
  timestamp: number;
}

export const DEFAULT_INTERVAL_MS = 5_000;
export const MOVING_INTERVAL_MS = 2_000;
export const IDLE_INTERVAL_MS = 8_000;
export const MOVEMENT_THRESHOLD_METERS = 5;
export const CLOSE_TARGET_THRESHOLD_METERS = 80;
export const MAX_BACKGROUND_INTERVAL_MS = 20_000;
const LOCATION_FETCH_TIMEOUT_MS = 12_000;

interface TrackingProfile {
  locationAccuracy: Location.Accuracy;
  baseIntervalMs: number;
  movingIntervalMs: number;
  idleIntervalMs: number;
  minIntervalMs: number;
}

export interface AdaptiveTrackingHints {
  accuracyMode: AccuracyMode;
  isBackgrounded: boolean;
  distanceToTargetMeters: number | null;
}

const TRACKING_PROFILES: Record<AccuracyMode, TrackingProfile> = {
  1: {
    locationAccuracy: Location.Accuracy.Lowest,
    baseIntervalMs: 10_000,
    movingIntervalMs: 8_000,
    idleIntervalMs: 12_000,
    minIntervalMs: 7_000
  },
  2: {
    locationAccuracy: Location.Accuracy.Low,
    baseIntervalMs: 7_000,
    movingIntervalMs: 6_000,
    idleIntervalMs: 8_000,
    minIntervalMs: 4_000
  },
  3: {
    locationAccuracy: Location.Accuracy.Balanced,
    baseIntervalMs: DEFAULT_INTERVAL_MS,
    movingIntervalMs: MOVING_INTERVAL_MS,
    idleIntervalMs: IDLE_INTERVAL_MS,
    minIntervalMs: 1_500
  },
  4: {
    locationAccuracy: Location.Accuracy.High,
    baseIntervalMs: 2_500,
    movingIntervalMs: 2_000,
    idleIntervalMs: 3_500,
    minIntervalMs: 1_200
  },
  5: {
    locationAccuracy: Location.Accuracy.Highest,
    baseIntervalMs: 1_000,
    movingIntervalMs: 1_000,
    idleIntervalMs: 1_500,
    minIntervalMs: 800
  }
};

const toTrackingProfile = (mode: number): TrackingProfile => {
  const rounded = Math.round(mode);
  if (rounded <= 1) {
    return TRACKING_PROFILES[1];
  }
  if (rounded >= 5) {
    return TRACKING_PROFILES[5];
  }
  return TRACKING_PROFILES[rounded as AccuracyMode];
};

const toLocationPoint = (value: Location.LocationObject): LocationPoint => ({
  lat: value.coords.latitude,
  lng: value.coords.longitude,
  timestamp: value.timestamp ?? Date.now()
});

const readLastKnownLocation = async (): Promise<LocationPoint | null> => {
  const lastKnown = await Location.getLastKnownPositionAsync({
    maxAge: 60_000,
    requiredAccuracy: 250
  });

  if (!lastKnown) {
    return null;
  }

  return toLocationPoint(lastKnown);
};

export const requestForegroundLocationPermission = async (): Promise<boolean> => {
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === 'granted';
};

export const startAdaptiveLocationTracking = (
  onLocation: (location: LocationPoint) => void,
  onError?: (message: string) => void,
  getHints?: () => AdaptiveTrackingHints
): (() => void) => {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastLocation: LocationPoint | null = null;
  let idleStreak = 0;

  const readHints = (): AdaptiveTrackingHints =>
    getHints?.() ?? {
      accuracyMode: 3,
      isBackgrounded: false,
      distanceToTargetMeters: null
    };

  const computeNextInterval = (
    profile: TrackingProfile,
    movedDistanceMeters: number | null,
    hints: AdaptiveTrackingHints
  ): number => {
    let nextInterval = profile.baseIntervalMs;
    if (typeof movedDistanceMeters === 'number') {
      const movedEnough = movedDistanceMeters >= MOVEMENT_THRESHOLD_METERS;
      if (movedEnough) {
        idleStreak = 0;
      } else {
        idleStreak += 1;
      }
      nextInterval = movedEnough ? profile.movingIntervalMs : profile.idleIntervalMs;
    }

    if (
      typeof hints.distanceToTargetMeters === 'number' &&
      hints.distanceToTargetMeters <= CLOSE_TARGET_THRESHOLD_METERS
    ) {
      nextInterval = Math.max(profile.minIntervalMs, Math.round(nextInterval * 0.65));
    }

    if (idleStreak >= 3) {
      nextInterval = Math.round(nextInterval * 1.2);
    }

    if (hints.isBackgrounded) {
      nextInterval = Math.min(
        MAX_BACKGROUND_INTERVAL_MS,
        Math.round(nextInterval * 1.8)
      );
    }

    return Math.max(profile.minIntervalMs, nextInterval);
  };

  const schedule = (delay: number): void => {
    timer = setTimeout(() => {
      void tick();
    }, delay);
  };

  const tick = async (): Promise<void> => {
    if (cancelled) {
      return;
    }

    try {
      const hints = readHints();
      const profile = toTrackingProfile(hints.accuracyMode);
      const current = (await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: profile.locationAccuracy,
          mayShowUserSettingsDialog: true
        }),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Timed out waiting for GPS fix.')), LOCATION_FETCH_TIMEOUT_MS);
        })
      ])) as Location.LocationObject;

      const location = toLocationPoint(current);

      onLocation(location);

      const distanceMoved = lastLocation
        ? calculateDistanceMeters(lastLocation, location)
        : null;
      const nextInterval = computeNextInterval(profile, distanceMoved, hints);

      lastLocation = location;
      schedule(nextInterval);
    } catch (error) {
      try {
        const fallback = await readLastKnownLocation();
        if (fallback) {
          const hints = readHints();
          const profile = toTrackingProfile(hints.accuracyMode);
          onLocation(fallback);
          lastLocation = fallback;
          const fallbackInterval = computeNextInterval(profile, null, hints);
          schedule(fallbackInterval);
          return;
        }
      } catch {
        // ignore fallback errors and report the original issue below
      }

      const message =
        error instanceof Error
          ? error.message
          : 'Unable to read device location.';
      onError?.(`Location update failed: ${message}`);
      const hints = readHints();
      const profile = toTrackingProfile(hints.accuracyMode);
      schedule(Math.max(profile.baseIntervalMs, DEFAULT_INTERVAL_MS));
    }
  };

  void tick();

  return () => {
    cancelled = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
};
