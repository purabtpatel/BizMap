import 'react-native-gesture-handler';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { restoreSession } from '../src/lib/auth';
import { useAuthStore } from '../src/store/useAuthStore';

export default function RootLayout() {
  const { setSession, setInitialized, initialized } = useAuthStore();

  useEffect(() => {
    const timeout = setTimeout(() => setInitialized(true), 5000);

    restoreSession().then((user) => {
      setSession(user);
    }).catch(() => {}).finally(() => {
      clearTimeout(timeout);
      setInitialized(true);
    });

    return () => clearTimeout(timeout);
  }, []);

  if (!initialized) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View style={{ flex: 1, backgroundColor: '#0A0E1A' }} />
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </GestureHandlerRootView>
  );
}
