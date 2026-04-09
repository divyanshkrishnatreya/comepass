import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import * as Linking from 'expo-linking';

import { ensureSessionExists } from '../services/firebase';
import { useSessionStore } from '../store/useSessionStore';
import { generateSessionCode, isValidSessionCode } from '../utils/math';

const HomeScreen = (): React.JSX.Element => {
  const setSessionId = useSessionStore((state) => state.setSessionId);
  const setConnectionStatus = useSessionStore((state) => state.setConnectionStatus);
  const setErrorMessage = useSessionStore((state) => state.setErrorMessage);

  const [sessionInput, setSessionInput] = useState('');
  const [recentSessionCode, setRecentSessionCode] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const deepLinkPreview = useMemo(() => {
    const candidate =
      recentSessionCode ??
      (isValidSessionCode(sessionInput.trim().toUpperCase())
        ? sessionInput.trim().toUpperCase()
        : null);

    if (!candidate) {
      return null;
    }

    return Linking.createURL('join', {
      queryParams: { sessionId: candidate }
    });
  }, [recentSessionCode, sessionInput]);

  const enterSession = async (sessionCode: string): Promise<void> => {
    const normalized = sessionCode.trim().toUpperCase();

    setConnectionStatus('connecting');
    setErrorMessage(null);
    setLocalError(null);
    setSessionId(normalized);
    setRecentSessionCode(normalized);

    try {
      await ensureSessionExists(normalized);
    } catch (error) {
      const message = 'Session opened, but realtime sync is unavailable right now.';
      setLocalError(message);
      setErrorMessage(message);
      setConnectionStatus('offline');
    }
  };

  const onCreate = async (): Promise<void> => {
    const code = generateSessionCode(6);
    await enterSession(code);
  };

  const onJoin = async (): Promise<void> => {
    const normalized = sessionInput.trim().toUpperCase();
    if (!isValidSessionCode(normalized)) {
      setLocalError('Session code must be 6 letters or digits.');
      return;
    }

    await enterSession(normalized);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Live Direction Compass</Text>
        <Text style={styles.subtitle}>
          Create a session or join with a 6-character code.
        </Text>

        <Pressable onPress={() => void onCreate()} style={[styles.button, styles.createButton]}>
          <Text style={styles.buttonText}>Create New Session</Text>
        </Pressable>

        <Text style={styles.orText}>OR</Text>

        <TextInput
          value={sessionInput}
          onChangeText={setSessionInput}
          placeholder="Enter session code"
          autoCapitalize="characters"
          maxLength={6}
          style={styles.input}
        />

        <Pressable onPress={() => void onJoin()} style={[styles.button, styles.joinButton]}>
          <Text style={styles.buttonText}>Join Session</Text>
        </Pressable>

        {deepLinkPreview ? (
          <Text style={styles.linkPreview}>Deep Link: {deepLinkPreview}</Text>
        ) : null}

        {localError ? <Text style={styles.errorText}>{localError}</Text> : null}
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#020617',
    justifyContent: 'center',
    padding: 20
  },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1e293b',
    shadowColor: '#38bdf8',
    shadowOpacity: 0.15,
    shadowOffset: {
      width: 0,
      height: 8
    },
    shadowRadius: 14,
    elevation: 6
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#f8fafc'
  },
  subtitle: {
    marginTop: 8,
    fontSize: 14,
    color: '#94a3b8'
  },
  button: {
    marginTop: 16,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center'
  },
  createButton: {
    backgroundColor: '#2563eb'
  },
  joinButton: {
    backgroundColor: '#0ea5e9'
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 15,
    letterSpacing: 0.3
  },
  orText: {
    marginTop: 18,
    marginBottom: 6,
    textAlign: 'center',
    color: '#64748b',
    fontWeight: '600'
  },
  input: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: 1,
    textAlign: 'center',
    backgroundColor: '#020617'
  },
  linkPreview: {
    marginTop: 14,
    fontSize: 12,
    color: '#94a3b8'
  },
  errorText: {
    marginTop: 10,
    color: '#b91c1c',
    fontSize: 13,
    fontWeight: '600'
  }
});

export default HomeScreen;
