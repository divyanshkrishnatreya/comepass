import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  Vibration,
  View
} from 'react-native';
import * as Linking from 'expo-linking';
import * as Network from 'expo-network';

import Compass from '../components/Compass';
import {
  getSensorIntervalForMode,
  startHeadingTracking,
  updateHeadingSensorIntervalForMode
} from '../services/compass';
import {
  checkRealtimeDatabaseHealth,
  ensureSessionExists,
  isFirebaseConfigured,
  registerDisconnectCleanup,
  removeUserState
} from '../services/firebase';
import {
  requestForegroundLocationPermission,
  startAdaptiveLocationTracking
} from '../services/location';
import {
  createDebouncedUserPublisher,
  listenToSessionUsers,
  STALE_OPACITY_WINDOW_MS,
  STALE_WINDOW_MS
} from '../services/sync';
import { AccuracyMode, CompassViewMode, useSessionStore } from '../store/useSessionStore';
import { calculateBearing, calculateDistanceMeters, normalizeDegrees, toDegrees } from '../utils/math';

type PresenceState = 'active' | 'stale';
type ProximityTrend = 'approaching' | 'moving-away' | 'stationary' | 'unknown';

interface CompassPeer {
  userId: string;
  distanceMeters: number;
  bearing: number;
  avatar: string;
  color: string;
  name: string;
  presence: PresenceState;
  lastUpdated: number;
  ageMs: number;
  accuracyMode: AccuracyMode;
  isOverridden: boolean;
}

interface DirectionTarget {
  userId: string | null;
  distanceMeters: number;
  bearing: number;
  name: string;
  mode: CompassViewMode;
}

interface LastSeenEntry {
  userId: string;
  name: string;
  ageMs: number;
}

const ARRIVAL_DISTANCE_METERS = 15;
const PROXIMITY_DELTA_THRESHOLD_METERS = 1.5;
const INTENSITY_DISTANCE_SCALE_METERS = 25;

const clamp = (value: number, min: number, max: number): number => {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
};

const formatLastSeen = (ageMs: number): string => {
  const totalSeconds = Math.max(1, Math.round(ageMs / 1000));
  if (totalSeconds < 60) {
    return `${totalSeconds}s ago`;
  }

  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes}m ago`;
  }

  const totalHours = Math.round(totalMinutes / 60);
  return `${totalHours}h ago`;
};

const formatProximityTrend = (trend: ProximityTrend): string => {
  switch (trend) {
    case 'approaching':
      return 'Approaching';
    case 'moving-away':
      return 'Moving away';
    case 'stationary':
      return 'Stationary';
    default:
      return 'Tracking';
  }
};

const ACCURACY_LEVELS: Array<{
  level: AccuracyMode;
  label: string;
  detail: string;
}> = [
  { level: 1, label: 'Ultra Saver', detail: '10s updates, lowest power' },
  { level: 2, label: 'Saver', detail: '6-8s updates' },
  { level: 3, label: 'Balanced', detail: '5s default updates' },
  { level: 4, label: 'High', detail: '2-3s updates' },
  { level: 5, label: 'Realtime', detail: '1s fastest updates' }
];

const SessionScreen = (): React.JSX.Element => {
  const userId = useSessionStore((state) => state.userId);
  const sessionId = useSessionStore((state) => state.sessionId);
  const myIdentity = useSessionStore((state) => state.myIdentity);
  const trackingEnabled = useSessionStore((state) => state.trackingEnabled);
  const accuracyMode = useSessionStore((state) => state.accuracyMode);
  const viewMode = useSessionStore((state) => state.viewMode);
  const permissionGranted = useSessionStore((state) => state.permissionGranted);
  const connectionStatus = useSessionStore((state) => state.connectionStatus);
  const myLocation = useSessionStore((state) => state.myLocation);
  const smoothedHeading = useSessionStore((state) => state.smoothedHeading);
  const remoteUsers = useSessionStore((state) => state.remoteUsers);
  const localOverrides = useSessionStore((state) => state.localOverrides);
  const targetUserId = useSessionStore((state) => state.targetUserId);
  const arrowRotation = useSessionStore((state) => state.arrowRotation);
  const distanceMeters = useSessionStore((state) => state.distanceMeters);
  const errorMessage = useSessionStore((state) => state.errorMessage);

  const setTrackingEnabled = useSessionStore((state) => state.setTrackingEnabled);
  const setAccuracyMode = useSessionStore((state) => state.setAccuracyMode);
  const setViewMode = useSessionStore((state) => state.setViewMode);
  const updateMyIdentity = useSessionStore((state) => state.updateMyIdentity);
  const setLocalOverride = useSessionStore((state) => state.setLocalOverride);
  const clearLocalOverride = useSessionStore((state) => state.clearLocalOverride);
  const setPermissionGranted = useSessionStore((state) => state.setPermissionGranted);
  const setConnectionStatus = useSessionStore((state) => state.setConnectionStatus);
  const setMyLocation = useSessionStore((state) => state.setMyLocation);
  const setHeading = useSessionStore((state) => state.setHeading);
  const setRemoteUsers = useSessionStore((state) => state.setRemoteUsers);
  const setArrowTarget = useSessionStore((state) => state.setArrowTarget);
  const setTargetUserId = useSessionStore((state) => state.setTargetUserId);
  const clearTarget = useSessionStore((state) => state.clearTarget);
  const setErrorMessage = useSessionStore((state) => state.setErrorMessage);
  const leaveSession = useSessionStore((state) => state.leaveSession);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [nameInput, setNameInput] = useState(myIdentity.name);
  const [avatarInput, setAvatarInput] = useState(myIdentity.avatar);
  const [selectedOverrideUserId, setSelectedOverrideUserId] = useState<string | null>(null);
  const [overrideNameInput, setOverrideNameInput] = useState('');
  const [overrideAvatarInput, setOverrideAvatarInput] = useState('');
  const [proximityTrend, setProximityTrend] = useState<ProximityTrend>('unknown');
  const [arrivalNoticeVisible, setArrivalNoticeVisible] = useState(false);

  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const previousDistanceRef = useRef<number | null>(null);
  const wasNearTargetRef = useRef(false);

  const sessionLink = useMemo(() => {
    if (!sessionId) {
      return '';
    }

    return Linking.createURL('join', {
      queryParams: { sessionId }
    });
  }, [sessionId]);

  const peers = useMemo<CompassPeer[]>(() => {
    if (!myLocation) {
      return [];
    }

    const now = Date.now();

    return Object.entries(remoteUsers)
      .flatMap(([candidateUserId, user]) => {
        if (candidateUserId === userId) {
          return [];
        }

        if (!user.isSharing) {
          return [];
        }

        const ageMs = Math.max(0, now - user.lastUpdated);
        if (ageMs > STALE_WINDOW_MS) {
          return [];
        }

        const presence: PresenceState =
          ageMs > STALE_OPACITY_WINDOW_MS ? 'stale' : 'active';

        const override = localOverrides[candidateUserId];
        const distanceMetersToPeer = calculateDistanceMeters(myLocation, user);
        const bearingToPeer = calculateBearing(myLocation, user);

        return [
          {
            userId: candidateUserId,
            distanceMeters: distanceMetersToPeer,
            bearing: bearingToPeer,
            avatar: override?.avatar ?? user.avatar,
            color: user.color,
            name: override?.name ?? user.name,
            presence,
            lastUpdated: user.lastUpdated,
            ageMs,
            accuracyMode: user.accuracyMode,
            isOverridden: Boolean(override)
          }
        ];
      })
      .sort((left, right) => left.distanceMeters - right.distanceMeters);
  }, [localOverrides, myLocation, remoteUsers, userId]);

  const lastSeenEntries = useMemo<LastSeenEntry[]>(() => {
    const now = Date.now();

    return Object.entries(remoteUsers)
      .flatMap(([candidateUserId, user]) => {
        if (candidateUserId === userId || !user.isSharing) {
          return [];
        }

        const ageMs = Math.max(0, now - user.lastUpdated);
        if (ageMs <= STALE_WINDOW_MS) {
          return [];
        }

        const override = localOverrides[candidateUserId];
        return [
          {
            userId: candidateUserId,
            name: override?.name ?? user.name,
            ageMs
          }
        ];
      })
      .sort((left, right) => left.ageMs - right.ageMs)
      .slice(0, 4);
  }, [localOverrides, remoteUsers, userId]);

  const overrideCandidates = useMemo(
    () =>
      Object.entries(remoteUsers)
        .flatMap(([candidateUserId, user]) => {
          if (candidateUserId === userId) {
            return [];
          }

          const override = localOverrides[candidateUserId];
          return [
            {
              userId: candidateUserId,
              name: override?.name ?? user.name,
              avatar: override?.avatar ?? user.avatar
            }
          ];
        })
        .sort((left, right) => left.name.localeCompare(right.name)),
    [localOverrides, remoteUsers, userId]
  );

  const activePeerCount = useMemo(
    () => peers.filter((peer) => peer.presence === 'active').length,
    [peers]
  );

  const stalePeerCount = useMemo(
    () => peers.filter((peer) => peer.presence === 'stale').length,
    [peers]
  );

  const focusTarget = useMemo<DirectionTarget | null>(() => {
    if (peers.length === 0) {
      return null;
    }

    if (targetUserId) {
      const selected = peers.find((peer) => peer.userId === targetUserId);
      if (selected) {
        return {
          userId: selected.userId,
          distanceMeters: selected.distanceMeters,
          bearing: selected.bearing,
          name: selected.name,
          mode: 'focus'
        };
      }
    }

    const nearest = peers[0];
    if (!nearest) {
      return null;
    }

    return {
      userId: nearest.userId,
      distanceMeters: nearest.distanceMeters,
      bearing: nearest.bearing,
      name: nearest.name,
      mode: 'focus'
    };
  }, [peers, targetUserId]);

  const groupTarget = useMemo<DirectionTarget | null>(() => {
    if (peers.length === 0) {
      return null;
    }

    let x = 0;
    let y = 0;
    let totalWeight = 0;
    let weightedDistance = 0;

    peers.forEach((peer) => {
      const scaledDistance = Math.max(1, peer.distanceMeters / INTENSITY_DISTANCE_SCALE_METERS);
      const weight = clamp(1 / scaledDistance, 0.12, 1);
      const radians = (peer.bearing * Math.PI) / 180;

      x += Math.sin(radians) * weight;
      y += Math.cos(radians) * weight;
      totalWeight += weight;
      weightedDistance += peer.distanceMeters * weight;
    });

    if (totalWeight <= 0) {
      return null;
    }

    return {
      userId: null,
      distanceMeters: weightedDistance / totalWeight,
      bearing: normalizeDegrees(toDegrees(Math.atan2(x, y))),
      name: 'Group centroid',
      mode: 'group'
    };
  }, [peers]);

  const resolvedTarget = useMemo<DirectionTarget | null>(
    () => (viewMode === 'group' ? groupTarget : focusTarget),
    [focusTarget, groupTarget, viewMode]
  );

  const targetDistanceMeters = resolvedTarget?.distanceMeters ?? null;
  const isNearTarget =
    typeof targetDistanceMeters === 'number' &&
    targetDistanceMeters < ARRIVAL_DISTANCE_METERS;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    const syncNetwork = async (): Promise<void> => {
      const state = await Network.getNetworkStateAsync();
      if (!mounted) {
        return;
      }
      const hasInternet = state.isInternetReachable !== false;
      setConnectionStatus(state.isConnected && hasInternet ? 'connected' : 'offline');
    };

    void syncNetwork();

    const subscription = Network.addNetworkStateListener((state) => {
      const hasInternet = state.isInternetReachable !== false;
      setConnectionStatus(state.isConnected && hasInternet ? 'connected' : 'offline');
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [setConnectionStatus]);

  useEffect(() => {
    if (!sessionId) {
      return;
    }

    let active = true;
    setConnectionStatus('connecting');
    void checkRealtimeDatabaseHealth().then((health) => {
      if (!active || health.ok) {
        return;
      }

      setConnectionStatus('offline');
      setErrorMessage(health.reason ?? 'Realtime sync unavailable.');
    });
    void ensureSessionExists(sessionId).catch(() => {
      if (!active) {
        return;
      }

      setConnectionStatus('offline');
      setErrorMessage('Realtime sync unavailable. Check Firebase Realtime Database URL.');
    });

    const unsubscribe = listenToSessionUsers(
      sessionId,
      (users) => {
        if (!active) {
          return;
        }

        setRemoteUsers(users);
        if (useSessionStore.getState().connectionStatus !== 'offline') {
          setConnectionStatus('connected');
        }
      },
      (message) => {
        if (!active) {
          return;
        }

        if (isFirebaseConfigured) {
          setConnectionStatus('offline');
        }
        setErrorMessage(message);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [sessionId, setConnectionStatus, setErrorMessage, setRemoteUsers]);

  useEffect(() => {
    updateHeadingSensorIntervalForMode(accuracyMode);
  }, [accuracyMode]);

  useEffect(() => {
    if (!sessionId) {
      return;
    }

    if (!trackingEnabled) {
      setPermissionGranted(null);
      void removeUserState(sessionId, userId);
      return;
    }

    const publisher = createDebouncedUserPublisher(sessionId, userId, (message) => {
      setConnectionStatus('offline');
      setErrorMessage(`Sync write failed: ${message}`);
    });
    let stopLocation: () => void = () => undefined;
    let stopHeading: () => void = () => undefined;
    let active = true;

    const publishLatestSnapshot = (): void => {
      const snapshotState = useSessionStore.getState();
      const currentLocation = snapshotState.myLocation;
      if (!currentLocation) {
        return;
      }

      publisher.publish({
        lat: currentLocation.lat,
        lng: currentLocation.lng,
        heading: snapshotState.smoothedHeading,
        avatar: snapshotState.myIdentity.avatar,
        color: snapshotState.myIdentity.color,
        name: snapshotState.myIdentity.name,
        isSharing: true,
        lastUpdated: Date.now(),
        accuracyMode: snapshotState.accuracyMode
      });
    };

    const startTracking = async (): Promise<void> => {
      const granted = await requestForegroundLocationPermission();
      if (!active) {
        return;
      }

      setPermissionGranted(granted);

      if (!granted) {
        setErrorMessage('Location permission is required to share direction.');
        setTrackingEnabled(false);
        return;
      }

      setErrorMessage(null);
      registerDisconnectCleanup(sessionId, userId);

      stopLocation = startAdaptiveLocationTracking(
        (location) => {
          setMyLocation(location);
          publishLatestSnapshot();
        },
        (message) => {
          setErrorMessage(message);
        },
        () => {
          const state = useSessionStore.getState();
          return {
            accuracyMode: state.accuracyMode,
            isBackgrounded: appStateRef.current !== 'active',
            distanceToTargetMeters: state.distanceMeters
          };
        }
      );

      stopHeading = startHeadingTracking(
        (rawHeading, smoothHeading) => {
          setHeading(rawHeading, smoothHeading);
          publishLatestSnapshot();
        },
        0.15,
        (message) => {
          setErrorMessage(message);
        },
        getSensorIntervalForMode(useSessionStore.getState().accuracyMode)
      );
    };

    void startTracking();

    return () => {
      active = false;
      stopLocation();
      stopHeading();
      void publisher.flushNow().catch(() => undefined);
      publisher.cancel();
    };
  }, [
    sessionId,
    trackingEnabled,
    userId,
    setPermissionGranted,
    setErrorMessage,
    setTrackingEnabled,
    setConnectionStatus,
    setMyLocation,
    setHeading
  ]);

  useEffect(() => {
    if (connectionStatus === 'offline') {
      return;
    }

    if (!resolvedTarget) {
      clearTarget();
      return;
    }

    const rawRotation = normalizeDegrees(resolvedTarget.bearing - smoothedHeading);
    setArrowTarget(
      rawRotation,
      resolvedTarget.distanceMeters,
      resolvedTarget.userId,
      isNearTarget ? 0.08 : 0.2
    );
  }, [
    resolvedTarget,
    smoothedHeading,
    isNearTarget,
    connectionStatus,
    setArrowTarget,
    clearTarget
  ]);

  useEffect(() => {
    if (targetDistanceMeters === null) {
      previousDistanceRef.current = null;
      setProximityTrend('unknown');
      return;
    }

    const previousDistance = previousDistanceRef.current;
    if (previousDistance === null) {
      previousDistanceRef.current = targetDistanceMeters;
      setProximityTrend('stationary');
      return;
    }

    const delta = targetDistanceMeters - previousDistance;
    if (delta <= -PROXIMITY_DELTA_THRESHOLD_METERS) {
      setProximityTrend('approaching');
    } else if (delta >= PROXIMITY_DELTA_THRESHOLD_METERS) {
      setProximityTrend('moving-away');
    } else {
      setProximityTrend('stationary');
    }

    previousDistanceRef.current = targetDistanceMeters;
  }, [targetDistanceMeters]);

  useEffect(() => {
    if (isNearTarget && !wasNearTargetRef.current) {
      Vibration.vibrate(220);
      setArrivalNoticeVisible(true);
    } else if (!isNearTarget && wasNearTargetRef.current) {
      setArrivalNoticeVisible(false);
    }

    wasNearTargetRef.current = isNearTarget;
  }, [isNearTarget]);

  useEffect(() => {
    if (!isSettingsOpen) {
      return;
    }

    setNameInput(myIdentity.name);
    setAvatarInput(myIdentity.avatar);
  }, [isSettingsOpen, myIdentity.avatar, myIdentity.name]);

  useEffect(() => {
    if (!isSettingsOpen) {
      return;
    }

    if (!selectedOverrideUserId) {
      const first = overrideCandidates[0];
      if (first) {
        setSelectedOverrideUserId(first.userId);
      }
      return;
    }

    const currentOverride = localOverrides[selectedOverrideUserId];
    setOverrideNameInput(currentOverride?.name ?? '');
    setOverrideAvatarInput(currentOverride?.avatar ?? '');
  }, [
    isSettingsOpen,
    localOverrides,
    overrideCandidates,
    selectedOverrideUserId
  ]);

  const onShare = async (): Promise<void> => {
    if (!sessionId) {
      return;
    }

    await Share.share({
      message: `Join my compass session ${sessionId}: ${sessionLink}`
    });
  };

  const onSelectTarget = useCallback(
    (selectedUserId: string) => {
      setTargetUserId(selectedUserId);
    },
    [setTargetUserId]
  );

  const onSaveProfile = (): void => {
    updateMyIdentity({
      name: nameInput,
      avatar: avatarInput
    });
  };

  const onSaveOverride = (): void => {
    if (!selectedOverrideUserId) {
      return;
    }
    setLocalOverride(selectedOverrideUserId, {
      name: overrideNameInput,
      avatar: overrideAvatarInput
    });
  };

  const onClearOverride = (): void => {
    if (!selectedOverrideUserId) {
      return;
    }
    clearLocalOverride(selectedOverrideUserId);
    setOverrideNameInput('');
    setOverrideAvatarInput('');
  };

  const onLeave = (): void => {
    if (sessionId) {
      void removeUserState(sessionId, userId);
    }
    leaveSession();
  };

  const hasSyncError = Boolean(
    errorMessage &&
      /(realtime|firebase|database|permission)/i.test(errorMessage)
  );
  const isEffectivelyOffline = connectionStatus === 'offline' || hasSyncError;

  const selectedAccuracyConfig = ACCURACY_LEVELS.find(
    (level) => level.level === accuracyMode
  ) ?? {
    level: 3 as AccuracyMode,
    label: 'Balanced',
    detail: '5s default updates'
  };

  const statusText =
    isEffectivelyOffline
      ? 'Offline mode: showing last known direction.'
      : isFirebaseConfigured
      ? 'Connected and syncing in realtime.'
      : 'Firebase not configured. Local sensor demo mode.';

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.statusBanner,
          isEffectivelyOffline ? styles.statusOffline : styles.statusOnline
        ]}
      >
        <Text style={styles.statusText}>{statusText}</Text>
      </View>

      {arrivalNoticeVisible ? (
        <View style={styles.arrivalBanner}>
          <Text style={styles.arrivalBannerText}>You&apos;re near</Text>
        </View>
      ) : null}

      <View style={styles.headerRow}>
        <View>
          <Text style={styles.sessionLabel}>Session {sessionId ?? '--'}</Text>
          <Text style={styles.peerCount}>
            Active peers: {activePeerCount} / Stale peers: {stalePeerCount}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable style={styles.shareButton} onPress={() => void onShare()}>
            <Text style={styles.shareButtonText}>Share</Text>
          </Pressable>
          <Pressable style={styles.settingsButton} onPress={() => setIsSettingsOpen(true)}>
            <Text style={styles.settingsButtonText}>Settings</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.modeRow}>
        <Text style={styles.modeLabel}>Mode</Text>
        <View style={styles.modeButtons}>
          <Pressable
            style={[
              styles.modeButton,
              viewMode === 'focus' ? styles.modeButtonActive : null
            ]}
            onPress={() => setViewMode('focus')}
          >
            <Text
              style={[
                styles.modeButtonText,
                viewMode === 'focus' ? styles.modeButtonTextActive : null
              ]}
            >
              Focus
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.modeButton,
              viewMode === 'group' ? styles.modeButtonActive : null
            ]}
            onPress={() => setViewMode('group')}
          >
            <Text
              style={[
                styles.modeButtonText,
                viewMode === 'group' ? styles.modeButtonTextActive : null
              ]}
            >
              Group
            </Text>
          </Pressable>
        </View>
      </View>

      <Compass
        rotation={arrowRotation}
        distanceMeters={distanceMeters}
        targetUserId={viewMode === 'focus' ? resolvedTarget?.userId ?? null : null}
        targetName={resolvedTarget?.name ?? null}
        mode={viewMode}
        stabilize={isNearTarget}
        myAvatar={myIdentity.avatar}
        myColor={myIdentity.color}
        peers={peers}
        onSelectTarget={onSelectTarget}
      />

      <View style={styles.proximityCard}>
        <Text style={styles.proximityLabel}>
          Proximity: {formatProximityTrend(proximityTrend)}
        </Text>
        <Text style={styles.proximitySubLabel}>
          Accuracy mode {accuracyMode}: {selectedAccuracyConfig.label}
        </Text>
      </View>

      {lastSeenEntries.length > 0 ? (
        <View style={styles.lastSeenCard}>
          <Text style={styles.lastSeenTitle}>Last seen</Text>
          {lastSeenEntries.map((entry) => (
            <Text key={entry.userId} style={styles.lastSeenItem}>
              {entry.name}: {formatLastSeen(entry.ageMs)}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={styles.controls}>
        <Text style={styles.controlTitle}>Share My Location</Text>
        <Switch
          value={trackingEnabled}
          onValueChange={setTrackingEnabled}
          trackColor={{ false: '#475569', true: '#0ea5e9' }}
          thumbColor={trackingEnabled ? '#e0f2fe' : '#e2e8f0'}
        />
      </View>

      <Text style={styles.headingText}>Heading: {Math.round(smoothedHeading)} deg</Text>
      {permissionGranted === false ? (
        <Text style={styles.warningText}>Location permission is blocked.</Text>
      ) : null}
      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      <Pressable style={styles.leaveButton} onPress={onLeave}>
        <Text style={styles.leaveButtonText}>Leave Session</Text>
      </Pressable>

      <Modal
        animationType="slide"
        transparent
        visible={isSettingsOpen}
        onRequestClose={() => setIsSettingsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Settings</Text>
              <Pressable onPress={() => setIsSettingsOpen(false)}>
                <Text style={styles.modalCloseText}>Close</Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.sectionTitle}>Accuracy vs Power</Text>
              <Text style={styles.sectionHint}>
                {selectedAccuracyConfig.detail}
              </Text>

              <View style={styles.sliderTrack}>
                {ACCURACY_LEVELS.map((level) => (
                  <Pressable
                    key={level.level}
                    style={[
                      styles.sliderStep,
                      level.level <= accuracyMode ? styles.sliderStepActive : null
                    ]}
                    onPress={() => setAccuracyMode(level.level)}
                  >
                    <Text
                      style={[
                        styles.sliderStepText,
                        level.level === accuracyMode ? styles.sliderStepTextActive : null
                      ]}
                    >
                      {level.level}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.levelLabels}>
                {ACCURACY_LEVELS.map((level) => (
                  <Text
                    key={`label-${level.level}`}
                    style={[
                      styles.levelLabel,
                      level.level === accuracyMode ? styles.levelLabelActive : null
                    ]}
                  >
                    {level.label}
                  </Text>
                ))}
              </View>

              <Text style={styles.sectionTitle}>Your Identity</Text>
              <TextInput
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="Display name"
                style={styles.input}
                placeholderTextColor="#64748b"
              />
              <TextInput
                value={avatarInput}
                onChangeText={setAvatarInput}
                placeholder="Avatar emoji or image URL"
                style={styles.input}
                placeholderTextColor="#64748b"
                autoCapitalize="none"
              />
              <Pressable style={styles.primaryActionButton} onPress={onSaveProfile}>
                <Text style={styles.primaryActionButtonText}>Save Profile</Text>
              </Pressable>

              <Text style={styles.sectionTitle}>Local Overrides</Text>
              <Text style={styles.sectionHint}>
                Override how specific users appear only on your device.
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.overrideUserList}
              >
                {overrideCandidates.map((candidate) => (
                  <Pressable
                    key={candidate.userId}
                    style={[
                      styles.overrideUserChip,
                      selectedOverrideUserId === candidate.userId
                        ? styles.overrideUserChipActive
                        : null
                    ]}
                    onPress={() => setSelectedOverrideUserId(candidate.userId)}
                  >
                    <Text style={styles.overrideUserChipAvatar}>{candidate.avatar}</Text>
                    <Text style={styles.overrideUserChipName}>{candidate.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              {selectedOverrideUserId ? (
                <View>
                  <TextInput
                    value={overrideNameInput}
                    onChangeText={setOverrideNameInput}
                    placeholder="Override name"
                    style={styles.input}
                    placeholderTextColor="#64748b"
                  />
                  <TextInput
                    value={overrideAvatarInput}
                    onChangeText={setOverrideAvatarInput}
                    placeholder="Override avatar (emoji or image URL)"
                    style={styles.input}
                    placeholderTextColor="#64748b"
                    autoCapitalize="none"
                  />
                  <View style={styles.overrideActions}>
                    <Pressable
                      style={styles.primaryActionButton}
                      onPress={onSaveOverride}
                    >
                      <Text style={styles.primaryActionButtonText}>Save Override</Text>
                    </Pressable>
                    <Pressable
                      style={styles.secondaryActionButton}
                      onPress={onClearOverride}
                    >
                      <Text style={styles.secondaryActionButtonText}>Clear</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Text style={styles.emptyOverrideText}>
                  No remote users yet. Ask someone to join this session.
                </Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#020617',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 22
  },
  statusBanner: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10
  },
  statusOnline: {
    backgroundColor: '#052e16',
    borderWidth: 1,
    borderColor: '#14532d'
  },
  statusOffline: {
    backgroundColor: '#450a0a',
    borderWidth: 1,
    borderColor: '#7f1d1d'
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#e2e8f0'
  },
  arrivalBanner: {
    backgroundColor: '#0f766e',
    borderColor: '#14b8a6',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 10
  },
  arrivalBannerText: {
    color: '#ecfeff',
    fontWeight: '700',
    textAlign: 'center'
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  sessionLabel: {
    fontSize: 18,
    fontWeight: '800',
    color: '#f8fafc'
  },
  peerCount: {
    marginTop: 2,
    color: '#94a3b8',
    fontSize: 13
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8
  },
  shareButton: {
    backgroundColor: '#1e3a8a',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  shareButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13
  },
  settingsButton: {
    backgroundColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  settingsButtonText: {
    color: '#e2e8f0',
    fontWeight: '700',
    fontSize: 13
  },
  modeRow: {
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10
  },
  modeLabel: {
    color: '#cbd5e1',
    fontWeight: '700',
    fontSize: 13
  },
  modeButtons: {
    flexDirection: 'row',
    gap: 8
  },
  modeButton: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  modeButtonActive: {
    borderColor: '#38bdf8',
    backgroundColor: '#082f49'
  },
  modeButtonText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700'
  },
  modeButtonTextActive: {
    color: '#e0f2fe'
  },
  proximityCard: {
    marginTop: 12,
    backgroundColor: '#0b1a2b',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e3a5f',
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  proximityLabel: {
    color: '#f8fafc',
    fontWeight: '700',
    fontSize: 14
  },
  proximitySubLabel: {
    marginTop: 4,
    color: '#93c5fd',
    fontSize: 12
  },
  lastSeenCard: {
    marginTop: 10,
    backgroundColor: '#111827',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1f2937',
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  lastSeenTitle: {
    color: '#cbd5e1',
    fontWeight: '700',
    marginBottom: 4
  },
  lastSeenItem: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2
  },
  controls: {
    marginTop: 14,
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  controlTitle: {
    color: '#e2e8f0',
    fontWeight: '700',
    fontSize: 15
  },
  headingText: {
    marginTop: 14,
    textAlign: 'center',
    color: '#94a3b8',
    fontWeight: '600'
  },
  warningText: {
    marginTop: 8,
    textAlign: 'center',
    color: '#f59e0b',
    fontWeight: '600',
    fontSize: 13
  },
  errorText: {
    marginTop: 8,
    textAlign: 'center',
    color: '#fda4af',
    fontWeight: '600',
    fontSize: 13
  },
  leaveButton: {
    marginTop: 'auto',
    backgroundColor: '#7f1d1d',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center'
  },
  leaveButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    letterSpacing: 0.3
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'flex-end'
  },
  modalCard: {
    maxHeight: '88%',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    backgroundColor: '#0b1220',
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 16,
    paddingTop: 14
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  modalTitle: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '800'
  },
  modalCloseText: {
    color: '#7dd3fc',
    fontWeight: '700'
  },
  modalScrollContent: {
    paddingVertical: 16,
    paddingBottom: 28
  },
  sectionTitle: {
    marginTop: 10,
    color: '#e2e8f0',
    fontWeight: '800',
    fontSize: 15
  },
  sectionHint: {
    marginTop: 4,
    color: '#94a3b8',
    fontSize: 12
  },
  sliderTrack: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8
  },
  sliderStep: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    paddingVertical: 10,
    backgroundColor: '#0f172a'
  },
  sliderStepActive: {
    backgroundColor: '#075985',
    borderColor: '#38bdf8'
  },
  sliderStepText: {
    color: '#cbd5e1',
    fontSize: 14,
    fontWeight: '700'
  },
  sliderStepTextActive: {
    color: '#ecfeff'
  },
  levelLabels: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  levelLabel: {
    fontSize: 11,
    color: '#64748b',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  levelLabelActive: {
    color: '#bae6fd',
    borderColor: '#0ea5e9'
  },
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    color: '#f8fafc',
    backgroundColor: '#020617',
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  primaryActionButton: {
    marginTop: 10,
    backgroundColor: '#0ea5e9',
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14
  },
  primaryActionButtonText: {
    color: '#082f49',
    fontWeight: '800'
  },
  overrideUserList: {
    marginTop: 10,
    paddingBottom: 4,
    gap: 8
  },
  overrideUserChip: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 88,
    alignItems: 'center'
  },
  overrideUserChipActive: {
    backgroundColor: '#082f49',
    borderColor: '#38bdf8'
  },
  overrideUserChipAvatar: {
    fontSize: 16
  },
  overrideUserChipName: {
    marginTop: 4,
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '700'
  },
  overrideActions: {
    flexDirection: 'row',
    gap: 8
  },
  secondaryActionButton: {
    marginTop: 10,
    backgroundColor: '#1e293b',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14
  },
  secondaryActionButtonText: {
    color: '#e2e8f0',
    fontWeight: '700'
  },
  emptyOverrideText: {
    marginTop: 10,
    color: '#64748b',
    fontSize: 12
  }
});

export default SessionScreen;
