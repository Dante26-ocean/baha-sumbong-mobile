import {
  Alert,
  Button,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '../context/AuthContext';
import AccountConfirmationScreen from '../screens/auth/AccountConfirmationScreen';
import RegistrationSubmittedScreen from '../screens/auth/RegistrationSubmittedScreen';
import { auth } from '../services/firebase';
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

  const profile = session.profile;

  function signOut() {
    if (busy) return;
    void logout().catch(() => Alert.alert('Could not sign out.'));
  }

  if (profile.role === 'resident' && profile.verificationStatus === 'pending') {
    return <RegistrationSubmittedScreen busy={busy} onSignOut={signOut} />;
  }

  if (
    profile.role === 'resident' &&
    (profile.verificationStatus === 'not_submitted' || profile.verificationStatus === 'rejected')
  ) {
    const user = auth.currentUser;
    const photoURL = user?.uid === profile.uid ? user.photoURL : null;

    return (
      <AccountConfirmationScreen
        key={profile.uid + ':' + profile.verificationStatus}
        profile={profile}
        photoURL={photoURL}
        busy={busy}
        onSignOut={signOut}
      />
    );
  }

  // Keep the existing status views for everyone else.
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
        onPress={signOut}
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
