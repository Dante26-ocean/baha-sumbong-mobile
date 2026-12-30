import ResidentScreen from '../screens/resident/ResidentScreen';
import AdminScreen from '../screens/admin/AdminScreen';
import { Alert } from 'react-native';

import { useAuth } from '../context/AuthContext';
import AccountConfirmationScreen from '../screens/auth/AccountConfirmationScreen';
import RegistrationSubmittedScreen from '../screens/auth/RegistrationSubmittedScreen';
import { auth } from '../services/firebase';
import LoginScreen from '../screens/LoginScreen';

export default function IndexScreen() {
  const { session, busy, logout } = useAuth();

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

  if (profile.role === 'admin') {
    return <AdminScreen key={profile.uid} profile={profile} busy={busy} onSignOut={signOut} />;
  }

  if (profile.role !== 'resident' || profile.verificationStatus !== 'approved') return null;
  return <ResidentScreen key={profile.uid} profile={profile} busy={busy} onSignOut={signOut} />;
}
