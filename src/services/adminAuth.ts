import {
  getIdTokenResult,
  signInWithEmailAndPassword,
  signOut,
} from '@react-native-firebase/auth';

import {
  doc,
  getDocFromServer,
} from '@react-native-firebase/firestore';

import { auth, db } from './firebase';

export type AdminProfile = {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin';
};

export async function signInAdmin(
  email: string,
  password: string,
): Promise<AdminProfile> {
  const address = email.trim();

  if (!address || !password) {
    throw new Error('Enter your email and password.');
  }

  const { user } = await signInWithEmailAndPassword(
    auth,
    address,
    password,
  );

  try {
    const token = await getIdTokenResult(user);

    const snapshot = await getDocFromServer(
      doc(db, 'users', user.uid),
    );

    const profile = snapshot.data();

    if (
      token.signInProvider !== 'password' ||
      profile?.uid !== user.uid ||
      profile?.role !== 'admin' ||
      auth.currentUser?.uid !== user.uid
    ) {
      throw new Error('Administrator access required.');
    }

    return {
      uid: user.uid,
      email: user.email ?? address,
      displayName:
        typeof profile.displayName === 'string' &&
        profile.displayName.trim()
          ? profile.displayName.trim()
          : 'BahaSumbong Administrator',
      role: 'admin',
    };
  } catch (error) {
    if (auth.currentUser?.uid === user.uid) {
      await signOut(auth);
    }

    throw error;
  }
}