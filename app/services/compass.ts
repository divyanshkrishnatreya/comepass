import { Magnetometer, MagnetometerMeasurement } from 'expo-sensors';

import { normalizeDegrees, toDegrees } from '../utils/math';
import { smoothCircularDegrees } from '../utils/smoothing';

const SENSOR_INTERVAL_MS = 300;

const headingFromMeasurement = (measurement: MagnetometerMeasurement): number => {
  const { x, y } = measurement;
  return normalizeDegrees(90 - toDegrees(Math.atan2(y, x)));
};

export const startHeadingTracking = (
  onHeading: (rawHeading: number, smoothedHeading: number) => void,
  alpha = 0.15,
  onError?: (message: string) => void
): (() => void) => {
  try {
    Magnetometer.setUpdateInterval(SENSOR_INTERVAL_MS);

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
