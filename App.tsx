import React, { useCallback, useEffect } from 'react';
import { SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import * as Linking from 'expo-linking';

import HomeScreen from './app/screens/HomeScreen';
import SessionScreen from './app/screens/SessionScreen';
import { useSessionStore } from './app/store/useSessionStore';
import { isValidSessionCode } from './app/utils/math';

const App = (): React.JSX.Element => {
  const sessionId = useSessionStore((state) => state.sessionId);
  const setSessionId = useSessionStore((state) => state.setSessionId);

  const applyIncomingUrl = useCallback(
    (url: string | null) => {
      if (!url) {
        return;
      }

      const parsed = Linking.parse(url);
      const rawSessionId = parsed.queryParams?.sessionId;
      if (typeof rawSessionId !== 'string') {
        return;
      }

      const normalized = rawSessionId.trim().toUpperCase();
      if (isValidSessionCode(normalized)) {
        setSessionId(normalized);
      }
    },
    [setSessionId]
  );

  const currentUrl = Linking.useURL();

  useEffect(() => {
    if (currentUrl) {
      applyIncomingUrl(currentUrl);
    }
  }, [currentUrl, applyIncomingUrl]);

  useEffect(() => {
    void Linking.getInitialURL().then((initialUrl) => {
      applyIncomingUrl(initialUrl);
    });
  }, [applyIncomingUrl]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      {sessionId ? <SessionScreen /> : <HomeScreen />}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#020617'
  }
});

export default App;
