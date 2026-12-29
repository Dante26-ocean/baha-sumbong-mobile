import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { signInAdmin } from '../services/adminAuth';
import { auth } from '../services/firebase';
import { signInResident } from '../services/residentAuth';

import {
  endSession,
  observeSession,
  type Session,
} from '../services/session';

type AuthValue = {
  session: Session;
  busy: boolean;
  canAccessAdmin: boolean;
  canAccessCommunity: boolean;
  loginAdmin: typeof signInAdmin;
  loginResident: typeof signInResident;
  logout: () => Promise<void>;
  retry: () => void;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [session, setSession] = useState<Session>({
    status: 'loading',
  });

  const [busy, setBusy] = useState(false);

  const [attempt, setAttempt] = useState(0);

  const locked = useRef(false);

  // Monitor Firebase authentication and profile changes
  useEffect(() => {
    if (busy) return;

    return observeSession((next) => {
      if (!locked.current) {
        setSession(next);
      }
    });
  }, [busy, attempt]);

  // Retry the session check
  function retry() {
    setSession({
      status: 'loading',
    });

    setAttempt((n) => n + 1);
  }

  // Prevent simultaneous authentication requests
  async function run<T>(
    action: () => Promise<T>,
  ): Promise<T> {
    if (locked.current) {
      throw new Error(
        'An authentication request is already running.',
      );
    }

    locked.current = true;

    setBusy(true);

    try {
      return await action();
    } finally {
      locked.current = false;

      setSession({
        status: auth.currentUser
          ? 'loading'
          : 'signedOut',
      });

      setBusy(false);

      setAttempt((n) => n + 1);
    }
  }

  const profile =
    session.status === 'ready' && !busy
      ? session.profile
      : null;

  const value: AuthValue = {
    session,

    busy,

    canAccessAdmin:
      profile?.role === 'admin',

    canAccessCommunity:
      profile?.role === 'resident' &&
      profile.verificationStatus === 'approved',

    loginAdmin: (email, password) =>
      run(() => signInAdmin(email, password)),

    loginResident: () =>
      run(signInResident),

    logout: () =>
      run(endSession),

    retry,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);

  if (!value) {
    throw new Error(
      'useAuth requires AuthProvider.',
    );
  }

  return value;
}