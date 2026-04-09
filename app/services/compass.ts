import { Magnetometer, MagnetometerMeasurement } from 'expo-sensors';

import { AccuracyMode } from '../store/useSessionStore';
import { normalizeDegrees, toDegrees } from '../utils/math';
import { smoothCircularDegrees } from '../utils/smoothing';

const SENSOR_INTERVAL_MS = 300;
const SENSOR_INTERVAL_BY_MODE: Record<AccuracyMode, number> = {
  1: 1_200,
  2: 800,
  3: 400,
  4: 200,
  5: 90
};

const headingFromMeasurement = (measurement: MagnetometerMeasurement): number => {
  const { x, y } = measurement;
  return normalizeDegrees(90 - toDegrees(Math.atan2(y, x)));
};

export const getSensorIntervalForMode = (mode: number): number => {
  const rounded = Math.round(mode);
  if (rounded <= 1) {
    return SENSOR_INTERVAL_BY_MODE[1];
  }
  if (rounded >= 5) {
    return SENSOR_INTERVAL_BY_MODE[5];
  }
  return SENSOR_INTERVAL_BY_MODE[rounded as AccuracyMode];
};

export const startHeadingTracking = (
  onHeading: (rawHeading: number, smoothedHeading: number) => void,
  alpha = 0.15,
  onError?: (message: string) => void,
  sensorIntervalMs = SENSOR_INTERVAL_MS
): (() => void) => {
  try {
    Magnetometer.setUpdateInterval(sensorIntervalMs);

    let smoothHeading: number | null = null;

    const subscription = Magnetometer.addListener((measurement) => {
      const rawHeading = headingFromMeasurement(measurement);
      smoothHeading =
        smoothHeading === null
          ? rawHeading
          : smoothCircularDegrees(smoothHeading, rawHeading, alpha);

      onHeading(rawHeading, smoothHeading);
    });

    return () => {
      subscription.remove();
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to start compass sensor tracking.';
    onError?.(message);
    return () => undefined;
  }
};

export const updateHeadingSensorIntervalForMode = (mode: number): void => {
  try {
    Magnetometer.setUpdateInterval(getSensorIntervalForMode(mode));
  } catch {
    // ignore when sensor is unavailable
  }
};
