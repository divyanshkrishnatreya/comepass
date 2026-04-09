import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';

import Avatar from './Avatar';
import AvatarBadge from './AvatarBadge';
import MagneticDot from './MagneticDot';
import Ripple from './Ripple';
import { CompassViewMode } from '../store/useSessionStore';
import { useCompassScaling } from '../utils/scaling';

interface CompassPeer {
  userId: string;
  distanceMeters: number;
  bearing: number;
  avatar: string;
  color: string;
  name: string;
  presence: 'active' | 'stale';
}

interface CompassProps {
  rotation: number;
  distanceMeters: number | null;
  targetUserId: string | null;
  targetName: string | null;
  mode: CompassViewMode;
  stabilize: boolean;
  myAvatar: string;
  myColor: string;
  peers: CompassPeer[];
  onSelectTarget: (userId: string) => void;
}

interface PeerWithAdjustedBearing extends CompassPeer {
  adjustedBearing: number;
}

const LIGHT_BG = '#0D0D0D';
const clamp = (value: number, min: number, max: number): number => {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
};

const normalizeDegrees = (value: number): number => {
  const normalized = value % 360;
  return normalized < 0 ? normalized + 360 : normalized;
};

const degreesDelta = (a: number, b: number): number => {
  const direct = Math.abs(a - b) % 360;
  return direct > 180 ? 360 - direct : direct;
};

const resolveAdjustedBearings = (peers: CompassPeer[]): PeerWithAdjustedBearing[] => {
  const thresholdDeg = 14;
  const shiftStepDeg = 5;
  const placedAngles: number[] = [];

  return [...peers]
    .sort((left, right) => left.bearing - right.bearing)
    .map((peer) => {
      let candidate = normalizeDegrees(peer.bearing);
      let loopGuard = 0;

      while (
        placedAngles.some((angle) => degreesDelta(angle, candidate) < thresholdDeg) &&
        loopGuard < 72
      ) {
        candidate = normalizeDegrees(candidate + shiftStepDeg);
        loopGuard += 1;
      }

      placedAngles.push(candidate);
      return {
        ...peer,
        adjustedBearing: candidate
      };
    });
};

const formatDistance = (distanceMeters: number | null): string => {
  if (distanceMeters === null) {
    return '--';
  }

  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }

  return `${(distanceMeters / 1000).toFixed(2)} km`;
};

const Compass = ({
  rotation,
  distanceMeters,
  targetUserId,
  targetName,
  mode,
  stabilize,
  myAvatar,
  myColor,
  peers,
  onSelectTarget
}: CompassProps): React.JSX.Element => {
  const scaling = useCompassScaling();
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);

  const selectorAnim = useRef(new Animated.Value(0)).current;
  const mountAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(mountAnim, {
      toValue: 1,
      damping: 12,
      stiffness: 140,
      mass: 0.8,
      useNativeDriver: true
    }).start();
  }, [mountAnim]);

  useEffect(() => {
    Animated.spring(selectorAnim, {
      toValue: isSelectorOpen ? 1 : 0,
      damping: 12,
      stiffness: 160,
      mass: 0.7,
      useNativeDriver: true
    }).start();
  }, [isSelectorOpen, selectorAnim]);

  const peersWithAdjustedBearing = useMemo(
    () => resolveAdjustedBearings(peers),
    [peers]
  );

  const selectorNodes = useMemo(
    () =>
      peersWithAdjustedBearing.map((peer, index) => {
        const angle =
          (index / Math.max(1, peersWithAdjustedBearing.length)) * Math.PI * 2 - Math.PI / 2;
        return {
          ...peer,
          offsetX: Math.cos(angle) * scaling.selectorRadius,
          offsetY: Math.sin(angle) * scaling.selectorRadius
        };
      }),
    [peersWithAdjustedBearing, scaling.selectorRadius]
  );

  const angleRad = (rotation * Math.PI) / 180;
  const rawPull = distanceMeters === null ? 0 : clamp(1 / Math.max(1, distanceMeters / 25), 0.12, 1);
  const parallaxBaseX = Math.cos(angleRad) * rawPull * scaling.parallaxDistance;
  const parallaxBaseY = Math.sin(angleRad) * rawPull * scaling.parallaxDistance;

  const backgroundParallax = {
    x: -parallaxBaseX * 0.35,
    y: -parallaxBaseY * 0.35
  };
  const rippleParallax = {
    x: -parallaxBaseX * 0.2,
    y: -parallaxBaseY * 0.2
  };
  const avatarParallax = {
    x: parallaxBaseX * 0.55,
    y: parallaxBaseY * 0.55
  };

  const center = scaling.compassSize / 2;
  const distanceLabelPrefix = mode === 'group' ? 'Group Distance' : 'Distance';
  const targetLabel =
    mode === 'group'
      ? `Group mode: ${peers.length} peers in view`
      : targetName
      ? `Target: ${targetName}`
      : 'Tap center to pick a target';

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          opacity: mountAnim,
          transform: [
            {
              scale: mountAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.96, 1]
              })
            }
          ]
        }
      ]}
    >
      <View
        style={[
          styles.dial,
          {
            width: scaling.compassSize,
            height: scaling.compassSize,
            borderRadius: scaling.compassSize / 2,
            shadowOffset: {
              width: -parallaxBaseX * 0.18,
              height: -parallaxBaseY * 0.18
            }
          }
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.backgroundGlow,
            {
              width: scaling.compassSize * 0.92,
              height: scaling.compassSize * 0.92,
              borderRadius: (scaling.compassSize * 0.92) / 2,
              transform: [
                { translateX: backgroundParallax.x },
                { translateY: backgroundParallax.y }
              ]
            }
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.innerGlow,
            {
              width: scaling.compassSize * 0.58,
              height: scaling.compassSize * 0.58,
              borderRadius: (scaling.compassSize * 0.58) / 2,
              transform: [
                { translateX: backgroundParallax.x * 1.2 },
                { translateY: backgroundParallax.y * 1.2 }
              ]
            }
          ]}
        />

        <Text style={[styles.cardinal, styles.north, { fontSize: scaling.typography.normal }]}>
          N
        </Text>
        <Text style={[styles.cardinal, styles.east, { fontSize: scaling.typography.small }]}>
          E
        </Text>
        <Text style={[styles.cardinal, styles.south, { fontSize: scaling.typography.small }]}>
          S
        </Text>
        <Text style={[styles.cardinal, styles.west, { fontSize: scaling.typography.small }]}>
          W
        </Text>

        <View
          style={[
            styles.avatarPlane,
            {
              transform: [{ translateX: avatarParallax.x }, { translateY: avatarParallax.y }]
            }
          ]}
        >
          {peersWithAdjustedBearing.map((peer, index) => (
            <Avatar
              key={peer.userId}
              avatar={peer.avatar}
              color={peer.color}
              name={peer.name}
              bearingDeg={peer.adjustedBearing}
              radius={scaling.ringRadius}
              size={scaling.avatarSize}
              presence={peer.presence}
              isSelected={peer.userId === targetUserId}
              onPress={() => onSelectTarget(peer.userId)}
              entryDelayMs={index * 35}
              style={{
                left: center - scaling.avatarSize / 2,
                top: center - scaling.avatarSize / 2
              }}
            />
          ))}
        </View>

        {selectorNodes.map((peer) => (
          <Animated.View
            key={`selector-${peer.userId}`}
            pointerEvents={isSelectorOpen ? 'auto' : 'none'}
            style={[
              styles.selectorItem,
              {
                left: center - scaling.selectorAvatarSize / 2,
                top: center - scaling.selectorAvatarSize / 2,
                opacity: selectorAnim,
                transform: [
                  { translateX: peer.offsetX },
                  { translateY: peer.offsetY },
                  {
                    scale: selectorAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.78, 1]
                    })
                  }
                ]
              }
            ]}
          >
            <Pressable
              onPress={() => {
                onSelectTarget(peer.userId);
                setIsSelectorOpen(false);
              }}
              style={[
                styles.selectorAvatar,
                {
                  width: scaling.selectorAvatarSize,
                  height: scaling.selectorAvatarSize,
                  borderRadius: scaling.selectorAvatarSize / 2,
                  borderColor: peer.color
                }
              ]}
            >
              <AvatarBadge
                avatar={peer.avatar}
                size={scaling.selectorAvatarSize * 0.7}
                textSize={scaling.selectorAvatarSize * 0.35}
              />
            </Pressable>
          </Animated.View>
        ))}

        <Pressable
          onPress={() => setIsSelectorOpen((current) => !current)}
          style={[
            styles.centerControl,
            {
              left: center - scaling.dotSize / 2,
              top: center - scaling.dotSize / 2,
              width: scaling.dotSize,
              height: scaling.dotSize
            }
          ]}
        >
          <Ripple
            size={scaling.rippleSize}
            color={myColor}
            style={{
              left: (scaling.dotSize - scaling.rippleSize) / 2 + rippleParallax.x,
              top: (scaling.dotSize - scaling.rippleSize) / 2 + rippleParallax.y
            }}
          />
          <MagneticDot
            size={scaling.dotSize}
            color={myColor}
            avatar={myAvatar}
            bearingDeg={rotation}
            headingDeg={0}
            distanceMeters={distanceMeters}
            gpsStable
            maxOffsetPx={stabilize ? scaling.maxDotOffset * 0.5 : scaling.maxDotOffset}
          />
        </Pressable>
      </View>

      <Text style={[styles.distanceLabel, { fontSize: scaling.typography.emphasis }]}>
        {distanceLabelPrefix}: {formatDistance(distanceMeters)}
      </Text>
      <Text style={[styles.targetLabel, { fontSize: scaling.typography.small }]}>
        {targetLabel}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    width: '100%'
  },
  dial: {
    borderWidth: 1,
    borderColor: '#2A2A2A',
    backgroundColor: LIGHT_BG,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0ea5e9',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 6,
    overflow: 'hidden'
  },
  backgroundGlow: {
    position: 'absolute',
    backgroundColor: 'rgba(30, 64, 175, 0.12)'
  },
  innerGlow: {
    position: 'absolute',
    backgroundColor: 'rgba(14, 165, 233, 0.1)'
  },
  cardinal: {
    position: 'absolute',
    fontWeight: '700',
    letterSpacing: 1,
    color: '#64748b'
  },
  north: {
    top: 14,
    color: '#f43f5e'
  },
  east: {
    right: 18
  },
  south: {
    bottom: 14
  },
  west: {
    left: 18
  },
  avatarPlane: {
    ...StyleSheet.absoluteFillObject
  },
  selectorItem: {
    position: 'absolute'
  },
  selectorAvatar: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#020617'
  },
  centerControl: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center'
  },
  distanceLabel: {
    marginTop: 18,
    fontWeight: '600',
    color: '#f8fafc'
  },
  targetLabel: {
    marginTop: 6,
    color: '#94a3b8'
  }
});

export default Compass;
