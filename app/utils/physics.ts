import { normalizeDegrees, toRadians } from './math';

const FRAME_DURATION_MS = 1000 / 60;
const MIN_NORMALIZED_DISTANCE = 0.1;
const MIN_FRAME_RATIO = 0.25;
const MAX_FRAME_RATIO = 4;

export interface DirectionVector {
  x: number;
  y: number;
  angleDeg: number;
}

export interface PhysicsConfig {
  stiffness: number;
  damping: number;
  minIntensity: number;
  maxIntensity: number;
  distanceScaleMeters: number;
  maxOffsetPx: number;
  maxStretch: number;
  unstableGpsFactor: number;
}

export interface MagneticState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stretchScaleX: number;
}

export interface MagneticInput {
  bearingDeg: number;
  headingDeg: number;
  distanceMeters: number | null | undefined;
  gpsStable: boolean;
  deltaMs?: number;
}

export interface SpringAxisResult {
  position: number;
  velocity: number;
}

export const DEFAULT_PHYSICS_CONFIG: PhysicsConfig = {
  stiffness: 0.1,
  damping: 0.8,
  minIntensity: 4,
  maxIntensity: 14,
  distanceScaleMeters: 25,
  maxOffsetPx: 12,
  maxStretch: 1.05,
  unstableGpsFactor: 0.6
};

export const createInitialMagneticState = (): MagneticState => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  stretchScaleX: 1
});

const clamp = (value: number, min: number, max: number): number => {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
};

const sanitizeDistance = (distanceMeters: number | null | undefined): number | null => {
  if (typeof distanceMeters !== 'number' || !Number.isFinite(distanceMeters)) {
    return null;
  }

  if (distanceMeters <= 0) {
    return null;
  }

  return distanceMeters;
};

const resolveFrameRatio = (deltaMs: number | undefined): number => {
  if (typeof deltaMs !== 'number' || !Number.isFinite(deltaMs) || deltaMs <= 0) {
    return 1;
  }

  return clamp(deltaMs / FRAME_DURATION_MS, MIN_FRAME_RATIO, MAX_FRAME_RATIO);
};

const resolveConfig = (config: PhysicsConfig): PhysicsConfig => ({
  stiffness: Math.max(0, config.stiffness),
  damping: clamp(config.damping, 0, 1),
  minIntensity: Math.max(0, config.minIntensity),
  maxIntensity: Math.max(0, config.maxIntensity),
  distanceScaleMeters: Math.max(1e-6, config.distanceScaleMeters),
  maxOffsetPx: Math.max(0, config.maxOffsetPx),
  maxStretch: Math.max(1, config.maxStretch),
  unstableGpsFactor: clamp(config.unstableGpsFactor, 0, 1)
});

const clampVectorLength = (
  x: number,
  y: number,
  maxLength: number
): { x: number; y: number; length: number } => {
  const length = Math.hypot(x, y);
  if (length <= maxLength || length === 0) {
    return { x, y, length };
  }

  const ratio = maxLength / length;
  return {
    x: x * ratio,
    y: y * ratio,
    length: maxLength
  };
};

export const getDirectionVector = (input: MagneticInput): DirectionVector => {
  const angleDeg = normalizeDegrees(input.bearingDeg - input.headingDeg);
  const angleRad = toRadians(angleDeg);

  return {
    angleDeg,
    x: Math.cos(angleRad),
    y: Math.sin(angleRad)
  };
};

export const computePullIntensity = (
  input: MagneticInput,
  config: PhysicsConfig = DEFAULT_PHYSICS_CONFIG
): number => {
  const resolved = resolveConfig(config);
  const distanceMeters = sanitizeDistance(input.distanceMeters);
  if (distanceMeters === null) {
    return 0;
  }

  const normalizedDistance = Math.max(
    MIN_NORMALIZED_DISTANCE,
    distanceMeters / resolved.distanceScaleMeters
  );
  const stableIntensity = clamp(
    1 / normalizedDistance,
    resolved.minIntensity,
    resolved.maxIntensity
  );

  if (input.gpsStable) {
    return stableIntensity;
  }

  return stableIntensity * resolved.unstableGpsFactor;
};

export const stepSpringAxis = (
  position: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt = FRAME_DURATION_MS
): SpringAxisResult => {
  const frameRatio = resolveFrameRatio(dt);
  const safeStiffness = Math.max(0, stiffness);
  const safeDamping = clamp(damping, 0, 1);

  let nextVelocity = velocity + (target - position) * safeStiffness * frameRatio;
  nextVelocity *= Math.pow(safeDamping, frameRatio);
  const nextPosition = position + nextVelocity * frameRatio;

  return {
    position: nextPosition,
    velocity: nextVelocity
  };
};

export const stepMagneticState = (
  previousState: MagneticState,
  input: MagneticInput,
  config: PhysicsConfig = DEFAULT_PHYSICS_CONFIG
): MagneticState => {
  const resolved = resolveConfig(config);
  const frameRatio = resolveFrameRatio(input.deltaMs);
  const distanceMeters = sanitizeDistance(input.distanceMeters);

  if (distanceMeters === null) {
    const velocityDecay = Math.pow(resolved.damping, frameRatio);
    return {
      x: previousState.x,
      y: previousState.y,
      vx: previousState.vx * velocityDecay,
      vy: previousState.vy * velocityDecay,
      stretchScaleX: clamp(
        1 + (previousState.stretchScaleX - 1) * velocityDecay,
        1,
        resolved.maxStretch
      )
    };
  }

  const normalizedInput: MagneticInput = {
    ...input,
    distanceMeters
  };
  const direction = getDirectionVector(normalizedInput);
  const intensity = computePullIntensity(normalizedInput, resolved);

  const targetOffset = clampVectorLength(
    direction.x * intensity,
    direction.y * intensity,
    resolved.maxOffsetPx
  );

  const nextX = stepSpringAxis(
    previousState.x,
    previousState.vx,
    targetOffset.x,
    resolved.stiffness,
    resolved.damping,
    input.deltaMs
  );
  const nextY = stepSpringAxis(
    previousState.y,
    previousState.vy,
    targetOffset.y,
    resolved.stiffness,
    resolved.damping,
    input.deltaMs
  );

  const clampedOffset = clampVectorLength(
    nextX.position,
    nextY.position,
    resolved.maxOffsetPx
  );
  const reachedBoundary = clampedOffset.length >= resolved.maxOffsetPx;
  const boundaryDamping = reachedBoundary ? resolved.damping : 1;

  const normalizedOffset = resolved.maxOffsetPx
    ? clamp(clampedOffset.length / resolved.maxOffsetPx, 0, 1)
    : 0;
  const stretchScaleX = clamp(
    1 + (resolved.maxStretch - 1) * normalizedOffset,
    1,
    resolved.maxStretch
  );

  return {
    x: clampedOffset.x,
    y: clampedOffset.y,
    vx: nextX.velocity * boundaryDamping,
    vy: nextY.velocity * boundaryDamping,
    stretchScaleX
  };
};
