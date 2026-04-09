import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native';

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
  myAvatar: string;
  myColor: string;
  peers: CompassPeer[];
  onSelectTarget: (userId: string) => void;
}

interface Point {
  x: number;
  y: number;
}

const DIAL_SIZE = 320;
const DIAL_RADIUS = DIAL_SIZE / 2;
const AVATAR_RING_RADIUS = 120;
const SELECTOR_RADIUS = 96;
const CENTER_MAX_PULL_PX = 10;

const formatDistance = (distanceMeters: number | null): string => {
  if (distanceMeters === null) {
    return '--';
  }

  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }

  return `${(distanceMeters / 1000).toFixed(2)} km`;
};

const bearingToOffset = (bearing: number, radius: number): Point => {
  const radians = (bearing * Math.PI) / 180;
  return {
    x: Math.sin(radians) * radius,
    y: -Math.cos(radians) * radius
  };
};

const Compass = ({
  rotation,
  distanceMeters,
  targetUserId,
  targetName,
  myAvatar,
  myColor,
  peers,
  onSelectTarget
}: CompassProps): React.JSX.Element => {
  const [centerOffset, setCenterOffset] = useState<Point>({ x: 0, y: 0 });
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);
  const selectorAnim = useRef(new Animated.Value(0)).current;

  const currentOffsetRef = useRef<Point>({ x: 0, y: 0 });
  const targetOffsetRef = useRef<Point>({ x: 0, y: 0 });
  const animationFrameRef = useRef<number | null>(null);

  const peerNodes = useMemo(
    () =>
      peers.map((peer) => ({
        ...peer,
        offset: bearingToOffset(peer.bearing, AVATAR_RING_RADIUS)
      })),
    [peers]
  );

  const selectorNodes = useMemo(
    () =>
      peers.map((peer, index) => {
        const angle =
          (index / Math.max(1, peers.length)) * Math.PI * 2 - Math.PI / 2;
        return {
          ...peer,
          offset: {
            x: Math.cos(angle) * SELECTOR_RADIUS,
            y: Math.sin(angle) * SELECTOR_RADIUS
          }
        };
      }),
    [peers]
  );

  useEffect(() => {
    const hasTarget = Boolean(targetUserId);
    if (!hasTarget) {
      targetOffsetRef.current = { x: 0, y: 0 };
      return;
    }

    targetOffsetRef.current = bearingToOffset(rotation, CENTER_MAX_PULL_PX);
  }, [rotation, targetUserId]);

  useEffect(() => {
    const tick = (): void => {
      const current = currentOffsetRef.current;
      const target = targetOffsetRef.current;

      const next = {
        x: current.x + 0.1 * (target.x - current.x),
        y: current.y + 0.1 * (target.y - current.y)
      };

      currentOffsetRef.current = next;
      setCenterOffset(next);
      animationFrameRef.current = requestAnimationFrame(tick);
    };

    animationFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    Animated.timing(selectorAnim, {
      toValue: isSelectorOpen ? 1 : 0,
      duration: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    }).start();
  }, [isSelectorOpen, selectorAnim]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.dial}>
        <Text style={[styles.cardinal, styles.north]}>N</Text>
        <Text style={[styles.cardinal, styles.east]}>E</Text>
        <Text style={[styles.cardinal, styles.south]}>S</Text>
        <Text style={[styles.cardinal, styles.west]}>W</Text>

        {peerNodes.map((peer) => {
          const isSelected = peer.userId === targetUserId;

          return (
            <Pressable
              key={peer.userId}
              onPress={() => onSelectTarget(peer.userId)}
              style={[
                styles.peerAvatar,
                {
                  borderColor: peer.color,
                  opacity: peer.presence === 'active' ? 1 : 0.45,
                  transform: [
                    { translateX: peer.offset.x },
                    { translateY: peer.offset.y }
                  ]
                },
                isSelected ? styles.peerAvatarSelected : null
              ]}
            >
              <Text style={styles.peerAvatarText}>{peer.avatar}</Text>
            </Pressable>
          );
        })}

        {selectorNodes.map((peer) => (
          <Animated.View
            key={`selector-${peer.userId}`}
            pointerEvents={isSelectorOpen ? 'auto' : 'none'}
            style={[
              styles.selectorItem,
              {
                opacity: selectorAnim,
                transform: [
                  { translateX: peer.offset.x },
                  { translateY: peer.offset.y },
                  {
                    scale: selectorAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.7, 1]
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
              style={[styles.selectorAvatar, { borderColor: peer.color }]}
            >
              <Text style={styles.selectorAvatarText}>{peer.avatar}</Text>
            </Pressable>
          </Animated.View>
        ))}

        <Pressable
          onPress={() => setIsSelectorOpen((current) => !current)}
          style={[
            styles.centerDot,
            {
              backgroundColor: myColor,
              shadowColor: myColor,
              transform: [
                { translateX: centerOffset.x },
                { translateY: centerOffset.y }
              ]
            }
          ]}
        >
          <Text style={styles.centerDotText}>{myAvatar}</Text>
        </Pressable>
      </View>

      <Text style={styles.distanceLabel}>Distance: {formatDistance(distanceMeters)}</Text>
      <Text style={styles.targetLabel}>
        {targetName ? `Target: ${targetName}` : 'Tap center to pick a target'}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    width: '100%'
  },
  dial: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_RADIUS,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0b1220',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0ea5e9',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: {
      width: 0,
      height: 8
    },
    elevation: 6,
    overflow: 'hidden'
  },
  cardinal: {
    position: 'absolute',
    fontWeight: '700',
    letterSpacing: 1,
    color: '#64748b'
  },
  north: {
    top: 14,
    fontSize: 18,
    color: '#f43f5e'
  },
  east: {
    right: 18,
    fontSize: 15
  },
  south: {
    bottom: 14,
    fontSize: 15
  },
  west: {
    left: 18,
    fontSize: 15
  },
  peerAvatar: {
    position: 'absolute',
    left: DIAL_RADIUS - 20,
    top: DIAL_RADIUS - 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center'
  },
  peerAvatarSelected: {
    borderWidth: 3,
    shadowColor: '#f8fafc',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: {
      width: 0,
      height: 0
    },
    elevation: 4
  },
  peerAvatarText: {
    fontSize: 18
  },
  selectorItem: {
    position: 'absolute',
    left: DIAL_RADIUS - 18,
    top: DIAL_RADIUS - 18
  },
  selectorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#020617'
  },
  selectorAvatarText: {
    fontSize: 16
  },
  centerDot: {
    position: 'absolute',
    left: DIAL_RADIUS - 24,
    top: DIAL_RADIUS - 24,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.6,
    shadowRadius: 12,
    shadowOffset: {
      width: 0,
      height: 0
    },
    elevation: 6
  },
  centerDotText: {
    fontSize: 22
  },
  distanceLabel: {
    marginTop: 18,
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc'
  },
  targetLabel: {
    marginTop: 6,
    fontSize: 13,
    color: '#94a3b8'
  }
});

export default Compass;
