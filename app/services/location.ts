import * as Location from 'expo-location';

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
const LOCATION_FETCH_TIMEOUT_MS = 12_000;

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
  onError?: (message: string) => void
): (() => void) => {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastLocation: LocationPoint | null = null;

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
      const current = (await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          mayShowUserSettingsDialog: true
        }),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Timed out waiting for GPS fix.')), LOCATION_FETCH_TIMEOUT_MS);
        })
      ])) as Location.LocationObject;

      const location = toLocationPoint(current);

      onLocation(location);

      let nextInterval = DEFAULT_INTERVAL_MS;
      if (lastLocation) {
        const distanceMoved = calculateDistanceMeters(lastLocation, location);
        nextInterval =
          distanceMoved >= MOVEMENT_THRESHOLD_METERS
            ? MOVING_INTERVAL_MS
            : IDLE_INTERVAL_MS;
      }

      lastLocation = location;
      schedule(nextInterval);
    } catch (error) {
      try {
        const fallback = await readLastKnownLocation();
        if (fallback) {
          onLocation(fallback);
          lastLocation = fallback;
          schedule(IDLE_INTERVAL_MS);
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
      schedule(DEFAULT_INTERVAL_MS);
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
