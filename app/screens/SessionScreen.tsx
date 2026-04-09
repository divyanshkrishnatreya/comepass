import React, { useCallback, useEffect, useMemo } from 'react';
import { Pressable, Share, StyleSheet, Switch, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import * as Network from 'expo-network';

import Compass from '../components/Compass';
import { startHeadingTracking } from '../services/compass';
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
import { useSessionStore } from '../store/useSessionStore';
import { calculateBearing, calculateDistanceMeters, normalizeDegrees } from '../utils/math';

type PresenceState = 'active' | 'stale';

interface CompassPeer {
  userId: string;
  distanceMeters: number;
  bearing: number;
  avatar: string;
  color: string;
  name: string;
  presence: PresenceState;
}

const SessionScreen = (): React.JSX.Element => {
  const userId = useSessionStore((state) => state.userId);
  const sessionId = useSessionStore((state) => state.sessionId);
  const myIdentity = useSessionStore((state) => state.myIdentity);
  const trackingEnabled = useSessionStore((state) => state.trackingEnabled);
  const permissionGranted = useSessionStore((state) => state.permissionGranted);
  const connectionStatus = useSessionStore((state) => state.connectionStatus);
  const myLocation = useSessionStore((state) => state.myLocation);
  const smoothedHeading = useSessionStore((state) => state.smoothedHeading);
  const remoteUsers = useSessionStore((state) => state.remoteUsers);
  const targetUserId = useSessionStore((state) => state.targetUserId);
  const arrowRotation = useSessionStore((state) => state.arrowRotation);
  const distanceMeters = useSessionStore((state) => state.distanceMeters);
  const errorMessage = useSessionStore((state) => state.errorMessage);

  const setTrackingEnabled = useSessionStore((state) => state.setTrackingEnabled);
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

        const ageMs = now - user.lastUpdated;
        if (ageMs > STALE_WINDOW_MS) {
          return [];
        }

        const distanceMetersToPeer = calculateDistanceMeters(myLocation, user);
        const bearingToPeer = calculateBearing(myLocation, user);
        const presence: PresenceState =
          ageMs > STALE_OPACITY_WINDOW_MS ? 'stale' : 'active';

        return [
          {
            userId: candidateUserId,
            distanceMeters: distanceMetersToPeer,
            bearing: bearingToPeer,
            avatar: user.avatar,
            color: user.color,
            name: user.name,
            presence
          }
        ];
      })
      .sort((left, right) => left.distanceMeters - right.distanceMeters);
  }, [myLocation, remoteUsers, userId]);

  const activePeerCount = useMemo(
    () => peers.filter((peer) => peer.presence === 'active').length,
    [peers]
  );

  const resolvedTarget = useMemo<CompassPeer | null>(() => {
    if (peers.length === 0) {
      return null;
    }

    if (targetUserId) {
      const selected = peers.find((peer) => peer.userId === targetUserId);
      if (selected) {
        return selected;
      }
    }

    return peers[0] ?? null;
  }, [peers, targetUserId]);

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
    if (!sessionId) {
      return;
    }

    if (!trackingEnabled) {
      setPermissionGranted(null);
      setTargetUserId(null);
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
        avatar: myIdentity.avatar,
        color: myIdentity.color,
        name: myIdentity.name,
        isSharing: true,
        lastUpdated: Date.now()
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
        }
      );
    };

    void startTracking();

    return () => {
      active = false;
      stopLocation();
      stopHeading();
      void publisher.flushNow().catch(() => undefined);
      publisher.cancel();
      void removeUserState(sessionId, userId);
    };
  }, [
    myIdentity.avatar,
    myIdentity.color,
    myIdentity.name,
    sessionId,
    trackingEnabled,
    userId,
    setPermissionGranted,
    setErrorMessage,
    setTrackingEnabled,
    setTargetUserId,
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
    setArrowTarget(rawRotation, resolvedTarget.distanceMeters, resolvedTarget.userId);
  }, [resolvedTarget, smoothedHeading, connectionStatus, setArrowTarget, clearTarget]);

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

      <View style={styles.headerRow}>
        <View>
          <Text style={styles.sessionLabel}>Session {sessionId ?? '--'}</Text>
          <Text style={styles.peerCount}>
            Active peers: {activePeerCount} / Sharing peers: {peers.length}
          </Text>
        </View>

        <Pressable style={styles.shareButton} onPress={() => void onShare()}>
          <Text style={styles.shareButtonText}>Share</Text>
        </Pressable>
      </View>

      <Compass
        rotation={arrowRotation}
        distanceMeters={distanceMeters}
        targetUserId={resolvedTarget?.userId ?? null}
        targetName={resolvedTarget?.name ?? null}
        myAvatar={myIdentity.avatar}
        myColor={myIdentity.color}
        peers={peers}
        onSelectTarget={onSelectTarget}
      />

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
    marginBottom: 14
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14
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
  controls: {
    marginTop: 18,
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
  }
});

export default SessionScreen;
