import React, { useEffect, useRef, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { stepSpringAxis } from '../utils/physics';

interface RippleCycleState {
  progress: number;
  velocity: number;
}

export interface RippleProps {
  size: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  paused?: boolean;
  minScale?: number;
  maxScale?: number;
  startOpacity?: number;
  loopDurationMs?: number;
  stiffness?: number;
  damping?: number;
}

const DEFAULT_MIN_SCALE = 1;
const DEFAULT_MAX_SCALE = 1.8;
const DEFAULT_START_OPACITY = 0.4;
const DEFAULT_LOOP_DURATION_MS = 2400;
const DEFAULT_STIFFNESS = 0.1;
const DEFAULT_DAMPING = 0.8;
const MIN_PROGRESS_RESET = 0.995;
const MIN_VELOCITY_RESET = 0.001;

const getNow = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

const clamp = (value: number, min: number, max: number): number => {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
};

const Ripple = ({
  size,
  color,
  style,
  paused = false,
  minScale = DEFAULT_MIN_SCALE,
  maxScale = DEFAULT_MAX_SCALE,
  startOpacity = DEFAULT_START_OPACITY,
  loopDurationMs = DEFAULT_LOOP_DURATION_MS,
  stiffness = DEFAULT_STIFFNESS,
  damping = DEFAULT_DAMPING
}: RippleProps): React.JSX.Element => {
  const [progress, setProgress] = useState(0);

  const frameRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);
  const cycleStartedAtRef = useRef<number>(0);
  const cycleRef = useRef<RippleCycleState>({
    progress: 0,
    velocity: 0
  });

  useEffect(() => {
    if (paused) {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      lastTimestampRef.current = null;
      return;
    }

    cycleStartedAtRef.current = getNow();

    const tick = (): void => {
      const now = getNow();
      const previous = lastTimestampRef.current;
      const deltaMs = previous === null ? undefined : now - previous;
      lastTimestampRef.current = now;

      const spring = stepSpringAxis(
        cycleRef.current.progress,
        cycleRef.current.velocity,
        1,
        stiffness,
        damping,
        deltaMs
      );

      const clampedProgress = clamp(spring.position, 0, 1);
      cycleRef.current = {
        progress: clampedProgress,
        velocity: spring.velocity
      };
      setProgress(clampedProgress);

      const elapsedMs = now - cycleStartedAtRef.current;
      const shouldReset =
        elapsedMs >= loopDurationMs &&
        clampedProgress >= MIN_PROGRESS_RESET &&
        Math.abs(spring.velocity) <= MIN_VELOCITY_RESET;

      if (shouldReset) {
        cycleRef.current = {
          progress: 0,
          velocity: 0
        };
        cycleStartedAtRef.current = now;
        setProgress(0);
      }

      frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      lastTimestampRef.current = null;
    };
  }, [paused, stiffness, damping, loopDurationMs]);

  const safeMinScale = Math.max(0, minScale);
  const safeMaxScale = Math.max(safeMinScale, maxScale);
  const scale = safeMinScale + (safeMaxScale - safeMinScale) * progress;
  const opacity = clamp(startOpacity * (1 - progress), 0, 1);

  return (
    <View
      pointerEvents="none"
      style={[
        styles.ripple,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity,
          transform: [{ scale }]
        },
        style
      ]}
    />
  );
};

const styles = StyleSheet.create({
  ripple: {
    position: 'absolute'
  }
});

export default React.memo(Ripple);
