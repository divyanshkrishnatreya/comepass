import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

const BASE_SCREEN_WIDTH = 375;
const SMALL_WIDTH_BREAKPOINT = 360;
const LARGE_WIDTH_BREAKPOINT = 430;
const SAFE_HORIZONTAL_PADDING = 32;

export interface TypographyScale {
  small: number;
  normal: number;
  emphasis: number;
}

export interface CompassScaling {
  screenWidth: number;
  screenHeight: number;
  scale: number;
  compassSize: number;
  ringRadius: number;
  selectorRadius: number;
  avatarSize: number;
  selectorAvatarSize: number;
  dotSize: number;
  rippleSize: number;
  maxDotOffset: number;
  parallaxDistance: number;
  typography: TypographyScale;
}

const clamp = (value: number, min: number, max: number): number => {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
};

const getCompassSize = (width: number): number => {
  const available = Math.max(220, width - SAFE_HORIZONTAL_PADDING);
  const preferred =
    width < SMALL_WIDTH_BREAKPOINT
      ? 220
      : width < LARGE_WIDTH_BREAKPOINT
      ? 260
      : Math.max(300, width * 0.72);

  return Math.min(preferred, available);
};

export const buildCompassScaling = (
  width: number,
  height: number
): CompassScaling => {
  const safeWidth = Math.max(280, width);
  const safeHeight = Math.max(560, height);
  const baseScale = safeWidth / BASE_SCREEN_WIDTH;
  const scale = clamp(baseScale, 0.86, 1.35);
  const compassSize = getCompassSize(safeWidth);

  return {
    screenWidth: safeWidth,
    screenHeight: safeHeight,
    scale,
    compassSize,
    ringRadius: compassSize * 0.38,
    selectorRadius: compassSize * 0.31,
    avatarSize: clamp(40 * scale, 32, 50),
    selectorAvatarSize: clamp(34 * scale, 30, 42),
    dotSize: clamp(50 * scale, 44, 62),
    rippleSize: clamp(70 * scale, 56, 88),
    maxDotOffset: clamp(12 * scale, 10, 16),
    parallaxDistance: clamp(10 * scale, 7, 14),
    typography: {
      small: clamp(12 * scale, 11, 14),
      normal: clamp(15 * scale, 14, 18),
      emphasis: clamp(20 * scale, 18, 24)
    }
  };
};

export const useCompassScaling = (): CompassScaling => {
  const { width, height } = useWindowDimensions();
  return useMemo(() => buildCompassScaling(width, height), [width, height]);
};
