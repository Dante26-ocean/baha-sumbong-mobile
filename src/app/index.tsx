import {
  Alert,
  Button,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '../context/AuthContext';
import LoginScreen from '../screens/LoginScreen';

export default function IndexScreen() {
  const {
    session,
    busy,
    logout,
  } = useAuth();

  // Show the login screen for signed-out users
  if (session.status === 'signedOut') {
    return <LoginScreen />;
  }

  if (session.status !== 'ready') {
    return null;
  }

  // Temporary authenticated screen
  // until the dashboard routes are implemented
  const profile = session.profile;

  return (
    <View style={styles.page}>
      <Text style={styles.title}>
        {profile.role === 'admin'
          ? 'Administrator'
          : 'Resident'}{' '}
        signed in
      </Text>

      {profile.role === 'resident' && (
        <Text>
          Verification:{' '}
          {profile.verificationStatus.replace(
            '_',
            ' ',
          )}
        </Text>
      )}

      <Button
        title="Sign out"
        disabled={busy}
        onPress={() => {
          void logout().catch(() =>
            Alert.alert('Could not sign out.'),
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
    backgroundColor: '#E7F0FA',
  },

  title: {
    fontSize: 20,
    color: '#0D2440',
    fontWeight: '600',
  },
});