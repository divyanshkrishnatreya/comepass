import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle
} from 'react-native';

import AvatarBadge from './AvatarBadge';
import { useMagneticMotion } from '../hooks/useMagneticMotion';

export interface AvatarProps {
  avatar: string;
  color: string;
  name: string;
  bearingDeg: number;
  radius: number;
  size: number;
  isSelected: boolean;
  presence: 'active' | 'stale';
  style?: StyleProp<ViewStyle>;
  entryDelayMs?: number;
  onPress: () => void;
}

const APPEAR_DAMPING = 12;
const APPEAR_STIFFNESS = 150;
const PULSE_DAMPING = 9;
const PULSE_STIFFNESS = 220;

const Avatar = ({
  avatar,
  color,
  name,
  bearingDeg,
  radius,
  size,
  isSelected,
  presence,
  style,
  entryDelayMs = 0,
  onPress
}: AvatarProps): React.JSX.Element => {
  const { state } = useMagneticMotion({
    input: {
      bearingDeg,
      headingDeg: 0,
      distanceMeters: 1,
      gpsStable: true
    },
    config: {
      minIntensity: radius,
      maxIntensity: radius,
      maxOffsetPx: radius,
      distanceScaleMeters: 1
    }
  });

  const appearAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.spring(appearAnim, {
        toValue: 1,
        damping: APPEAR_DAMPING,
        stiffness: APPEAR_STIFFNESS,
        mass: 0.7,
        useNativeDriver: true
      }).start();
    }, Math.max(0, entryDelayMs));

    return () => {
      clearTimeout(timer);
    };
  }, [appearAnim, entryDelayMs]);

  useEffect(() => {
    if (!isSelected) {
      return;
    }

    Animated.sequence([
      Animated.spring(pulseAnim, {
        toValue: 1.1,
        damping: PULSE_DAMPING,
        stiffness: PULSE_STIFFNESS,
        mass: 0.6,
        useNativeDriver: true
      }),
      Animated.spring(pulseAnim, {
        toValue: 1,
        damping: PULSE_DAMPING,
        stiffness: PULSE_STIFFNESS,
        mass: 0.6,
        useNativeDriver: true
      })
    ]).start();
  }, [isSelected, pulseAnim]);

  const baseOpacity = presence === 'active' ? 1 : 0.45;
  const animatedOpacity = appearAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, baseOpacity]
  });
  const appearScale = appearAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1]
  });
  const finalScale = useMemo(
    () => Animated.multiply(appearScale, pulseAnim),
    [appearScale, pulseAnim]
  );

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          opacity: animatedOpacity,
          transform: [{ translateX: state.x }, { translateY: state.y }, { scale: finalScale }]
        },
        style
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Select ${name}`}
        onPress={onPress}
        style={[
          styles.pressable,
          {
            borderRadius: size / 2,
            borderColor: color,
            borderWidth: isSelected ? size * 0.1 : size * 0.06
          }
        ]}
      >
        <AvatarBadge avatar={avatar} size={size * 0.8} />
      </Pressable>
      {isSelected ? (
        <Text style={[styles.selectedMarker, { fontSize: size * 0.18 }]}>●</Text>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center'
  },
  pressable: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(2, 6, 23, 0.85)'
  },
  selectedMarker: {
    position: 'absolute',
    bottom: -6,
    color: '#f8fafc'
  }
});

export default React.memo(Avatar);
