import {
  getIdTokenResult,
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
} from '@react-native-firebase/auth';

import {
  doc,
  runTransaction,
  serverTimestamp,
} from '@react-native-firebase/firestore';

import {
  GoogleSignin,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';

import { auth, db } from './firebase';

export type VerificationStatus =
  | 'not_submitted'
  | 'pending'
  | 'approved'
  | 'rejected';

export type ResidentProfile = {
  uid: string;
  email: string;
  displayName: string;
  role: 'resident';
  verificationStatus: VerificationStatus;
};

const webClientId =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();

if (webClientId) {
  GoogleSignin.configure({
    webClientId,
  });
}

function validStatus(
  value: unknown,
): value is VerificationStatus {
  return (
    value === 'not_submitted' ||
    value === 'pending' ||
    value === 'approved' ||
    value === 'rejected'
  );
}

export async function signInResident(): Promise<
  ResidentProfile | null
> {
  if (!webClientId) {
    throw new Error('Missing Google Web client ID.');
  }

  await GoogleSignin.hasPlayServices({
    showPlayServicesUpdateDialog: true,
  });

  const result = await GoogleSignin.signIn();

  if (!isSuccessResponse(result)) {
    return null;
  }

  const { idToken } = result.data;

  if (!idToken) {
    throw new Error('Google did not return an ID token.');
  }

  const credential = GoogleAuthProvider.credential(idToken);

  const { user } = await signInWithCredential(
    auth,
    credential,
  );

  try {
    const token = await getIdTokenResult(user);

    const { uid, email } = user;

    if (
      token.signInProvider !== 'google.com' ||
      !user.emailVerified ||
      !email
    ) {
      throw new Error(
        'A verified Google account is required.',
      );
    }

    const ref = doc(db, 'users', uid);

    const profile = await runTransaction<ResidentProfile>(
      db,
      async (tx) => {
        const snapshot = await tx.get(ref);

        const saved = snapshot.data();

        // First-time resident registration
        if (!saved) {
          const resident: ResidentProfile = {
            uid,
            email,
            displayName: (
              user.displayName?.trim() || 'Resident'
            ).slice(0, 100),
            role: 'resident',
            verificationStatus: 'not_submitted',
          };

          tx.set(ref, {
            ...resident,
            createdAt: serverTimestamp(),
          });

          return resident;
        }

        // Validate the existing resident profile
        if (
          saved.uid !== uid ||
          saved.role !== 'resident' ||
          typeof saved.displayName !== 'string' ||
          !validStatus(saved.verificationStatus)
        ) {
          throw new Error(
            'This account has no valid resident profile.',
          );
        }

        return {
          uid,
          email,
          displayName: saved.displayName,
          role: 'resident',
          verificationStatus: saved.verificationStatus,
        };
      },
    );

    if (auth.currentUser?.uid !== uid) {
      throw new Error(
        'The signed-in account changed. Please try again.',
      );
    }

    return profile;
  } catch (error) {
    if (auth.currentUser?.uid === user.uid) {
      await signOut(auth);
    }

    throw error;
  }
}