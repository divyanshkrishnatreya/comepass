import { normalizeDegrees, shortestAngleDelta } from './math';

const clampAlpha = (alpha: number): number => {
  if (alpha < 0) {
    return 0;
  }
  if (alpha > 1) {
    return 1;
  }
  return alpha;
};

export const lowPass = (previous: number, current: number, alpha: number): number => {
  const safeAlpha = clampAlpha(alpha);
  return previous + safeAlpha * (current - previous);
};

export const smoothCircularDegrees = (
  previous: number,
  current: number,
  alpha: number
): number => {
  const safeAlpha = clampAlpha(alpha);
  const delta = shortestAngleDelta(previous, current);
  return normalizeDegrees(previous + safeAlpha * delta);
};
