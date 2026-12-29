import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import {
  ActivityIndicator,
  Alert,
  Button,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  AuthProvider,
  useAuth,
} from '../context/AuthContext';

function AppNavigator() {
  const {
    session,
    busy,
    retry,
    logout,
  } = useAuth();

  // Check the current authentication session
  if (session.status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator
          size="large"
          color="#0866FF"
        />
      </View>
    );
  }

  // Handle account and connection errors
  if (session.status === 'error') {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>
          {session.message}
        </Text>

        <Button
          title="Retry"
          onPress={retry}
          disabled={busy}
        />

        <Button
          title="Sign out"
          disabled={busy}
          onPress={() => {
            void logout().catch(() =>
              Alert.alert(
                'Could not complete sign-out.',
              ),
            );
          }}
        />
      </View>
    );
  }

  // Application navigation
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: '#E7F0FA',
        },
      }}
    >
      <Stack.Screen name="index" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />

      <AppNavigator />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: '#E7F0FA',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },

  message: {
    color: '#0D2440',
    textAlign: 'center',
    fontSize: 16,
  },
});