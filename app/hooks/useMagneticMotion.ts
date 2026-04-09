import { useEffect, useMemo, useRef, useState } from 'react';

import {
  createInitialMagneticState,
  DEFAULT_PHYSICS_CONFIG,
  getDirectionVector,
  MagneticInput,
  MagneticState,
  PhysicsConfig,
  stepMagneticState
} from '../utils/physics';

export interface UseMagneticMotionArgs {
  input: MagneticInput;
  config?: Partial<PhysicsConfig>;
  paused?: boolean;
}

export interface UseMagneticMotionResult {
  state: MagneticState;
  angleDeg: number;
  directionX: number;
  directionY: number;
}

const getNow = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

export const useMagneticMotion = ({
  input,
  config,
  paused = false
}: UseMagneticMotionArgs): UseMagneticMotionResult => {
  const [renderState, setRenderState] = useState<MagneticState>(() =>
    createInitialMagneticState()
  );

  const stateRef = useRef(renderState);
  const frameRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);
  const inputRef = useRef(input);
  const configRef = useRef<PhysicsConfig>(DEFAULT_PHYSICS_CONFIG);

  const resolvedConfig = useMemo<PhysicsConfig>(
    () => ({
      ...DEFAULT_PHYSICS_CONFIG,
      ...config
    }),
    [config]
  );

  useEffect(() => {
    inputRef.current = input;
  }, [
    input.bearingDeg,
    input.headingDeg,
    input.distanceMeters,
    input.gpsStable,
    input.deltaMs
  ]);

  useEffect(() => {
    configRef.current = resolvedConfig;
  }, [resolvedConfig]);

  useEffect(() => {
    stateRef.current = renderState;
  }, [renderState]);

  useEffect(() => {
    if (paused) {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      lastTimestampRef.current = null;
      return;
    }

    const tick = (): void => {
      const now = getNow();
      const previousTimestamp = lastTimestampRef.current;
      const deltaMs = previousTimestamp === null ? undefined : now - previousTimestamp;
      lastTimestampRef.current = now;

      const nextState = stepMagneticState(
        stateRef.current,
        {
          ...inputRef.current,
          deltaMs: inputRef.current.deltaMs ?? deltaMs
        },
        configRef.current
      );

      stateRef.current = nextState;
      setRenderState(nextState);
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
  }, [paused]);

  const direction = useMemo(() => getDirectionVector(input), [
    input.bearingDeg,
    input.headingDeg,
    input.distanceMeters,
    input.gpsStable
  ]);

  return {
    state: renderState,
    angleDeg: direction.angleDeg,
    directionX: direction.x,
    directionY: direction.y
  };
};
