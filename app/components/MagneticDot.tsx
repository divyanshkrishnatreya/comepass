import React, { useMemo } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import AvatarBadge from './AvatarBadge';
import { useMagneticMotion } from '../hooks/useMagneticMotion';
import { PhysicsConfig } from '../utils/physics';

export interface MagneticDotProps {
  size: number;
  color: string;
  bearingDeg: number;
  headingDeg: number;
  distanceMeters: number | null | undefined;
  gpsStable?: boolean;
  maxOffsetPx?: number;
  physicsConfig?: Partial<PhysicsConfig>;
  style?: StyleProp<ViewStyle>;
  avatar?: string;
  children?: React.ReactNode;
}

const SHADOW_OFFSET_FACTOR = 0.2;

const clamp = (value: number, min: number, max: number): number => {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
};

const MagneticDot = ({
  size,
  color,
  bearingDeg,
  headingDeg,
  distanceMeters,
  gpsStable = true,
  maxOffsetPx,
  physicsConfig,
  style,
  avatar,
  children
}: MagneticDotProps): React.JSX.Element => {
  const resolvedMaxOffsetPx = maxOffsetPx ?? size * 0.25;

  const mergedConfig = useMemo(
    () => ({
      ...physicsConfig,
      maxOffsetPx: resolvedMaxOffsetPx
    }),
    [physicsConfig, resolvedMaxOffsetPx]
  );

  const { state, angleDeg } = useMagneticMotion({
    input: {
      bearingDeg,
      headingDeg,
      distanceMeters,
      gpsStable
    },
    config: mergedConfig
  });

  const shadowOffsetX = -state.x * SHADOW_OFFSET_FACTOR;
  const shadowOffsetY = -state.y * SHADOW_OFFSET_FACTOR;
  const squashScaleY = clamp(2 - state.stretchScaleX, 0.95, 1);

  const contentSize = size * 0.72;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.wrapper,
        {
          width: size,
          height: size
        },
        style
      ]}
    >
      <View
        style={[
          styles.dot,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: size * 0.045,
            backgroundColor: color,
            shadowColor: color,
            shadowOffset: {
              width: shadowOffsetX,
              height: shadowOffsetY
            },
            transform: [
              { translateX: state.x },
              { translateY: state.y },
              { rotate: `${angleDeg}deg` },
              { scaleX: state.stretchScaleX },
              { scaleY: squashScaleY },
              { rotate: `${-angleDeg}deg` }
            ]
          }
        ]}
      >
        {children ?? (avatar ? <AvatarBadge avatar={avatar} size={contentSize} /> : null)}
      </View>
      {!children && !avatar ? (
        <Text style={[styles.fallbackLabel, { fontSize: size * 0.3 }]}>•</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  dot: {
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: 'rgba(255,255,255,0.25)',
    shadowOpacity: 0.42,
    shadowRadius: 14,
    elevation: 7
  },
  fallbackLabel: {
    position: 'absolute',
    color: '#f8fafc'
  }
});

export default React.memo(MagneticDot);
