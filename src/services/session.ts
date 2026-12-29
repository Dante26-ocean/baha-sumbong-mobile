import {
  getIdTokenResult,
  onAuthStateChanged,
  signOut,
} from '@react-native-firebase/auth';

import {
  doc,
  onSnapshot,
} from '@react-native-firebase/firestore';

import {
  GoogleSignin,
} from '@react-native-google-signin/google-signin';

import type { AdminProfile } from './adminAuth';
import { auth, db } from './firebase';
import type { ResidentProfile } from './residentAuth';

export type Session =
  | {
      status: 'loading' | 'signedOut';
    }
  | {
      status: 'error';
      message: string;
    }
  | {
      status: 'ready';
      profile: AdminProfile | ResidentProfile;
    };

export function observeSession(
  send: (session: Session) => void,
) {
  let active = true;
  let stopProfile = () => {};

  const stopAuth = onAuthStateChanged(auth, (user) => {
    if (!active) return;

    stopProfile();

    // No authenticated account
    if (!user) {
      send({ status: 'signedOut' });
      return;
    }

    send({ status: 'loading' });

    const { uid, email, emailVerified } = user;

    let watching = true;
    let unsubscribe = () => {};

    const current = () =>
      watching && auth.currentUser?.uid === uid;

    const fail = () => {
      if (current()) {
        send({
          status: 'error',
          message:
            'Cannot verify your account. Check your connection and retry.',
        });
      }
    };

    const timer = setTimeout(fail, 12000);

    stopProfile = () => {
      watching = false;
      clearTimeout(timer);
      unsubscribe();
    };

    void getIdTokenResult(user)
      .then(({ signInProvider }) => {
        if (!current()) return;

        unsubscribe = onSnapshot(
          doc(db, 'users', uid),
          {
            includeMetadataChanges: true,
          },
          (snapshot) => {
            if (!current()) return;

            if (snapshot.metadata.hasPendingWrites) {
              return;
            }

            if (snapshot.metadata.fromCache) {
              return;
            }

            clearTimeout(timer);

            const data = snapshot.data();

            const status: unknown =
              data?.verificationStatus;

            if (
              email &&
              data?.uid === uid &&
              typeof data.displayName === 'string'
            ) {
              const base = {
                uid,
                email,
                displayName: data.displayName,
              };

              // Administrator account
              if (
                data.role === 'admin' &&
                signInProvider === 'password'
              ) {
                send({
                  status: 'ready',
                  profile: {
                    ...base,
                    role: 'admin',
                  },
                });

                return;
              }

              // Resident account
              if (
                data.role === 'resident' &&
                signInProvider === 'google.com' &&
                emailVerified &&
                (
                  status === 'not_submitted' ||
                  status === 'pending' ||
                  status === 'approved' ||
                  status === 'rejected'
                )
              ) {
                send({
                  status: 'ready',
                  profile: {
                    ...base,
                    role: 'resident',
                    verificationStatus: status,
                  },
                });

                return;
              }
            }

            send({
              status: 'error',
              message:
                'Account profile unavailable. Sign out and try again.',
            });
          },
          fail,
        );
      })
      .catch(fail);
  });

  return () => {
    active = false;
    stopProfile();
    stopAuth();
  };
}

export async function endSession() {
  await signOut(auth);

  if (GoogleSignin.hasPreviousSignIn()) {
    await GoogleSignin.signOut();
  }
}