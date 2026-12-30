import { useEffect, useState } from 'react';
import { doc, onSnapshot } from '@react-native-firebase/firestore';
import { getIdToken } from '@react-native-firebase/auth';
import { fetch } from 'expo/fetch';
import { auth, db } from './firebase';
import { photoFile } from './residentReports';

export type ProfileData = {
  displayName: string;
  phoneNumber: string;
  location: string;
  photoId: string;
  revision: string;
};
export type Edits = { displayName: string; phoneNumber: string; location: string; uri: string };
export function useOwnProfile(uid: string) {
  const [data, set] = useState<ProfileData | null>(null);
  const [notice, message] = useState('Loading profile…');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    const current = () => live && auth.currentUser?.uid === uid;
    const error = () => {
      if (current()) {
        set(null);
        message('Profile unavailable. Tap to retry.');
      }
    };
    message('Loading profile…');
    const stop = onSnapshot(
      doc(db, 'users', uid),
      { includeMetadataChanges: true },
      (snap) => {
        if (!current() || snap.metadata.hasPendingWrites) return;
        if (snap.metadata.fromCache) {
          message('Waiting for a connection…');
          return;
        }
        const p = snap.data();
        if (!p || p.uid !== uid || p.role !== 'resident' || p.verificationStatus !== 'approved') {
          error();
          return;
        }
        set({
          displayName: String(p.displayName || ''),
          phoneNumber: String(p.phoneNumber || ''),
          location: String(p.location || ''),
          photoId: String(p.profilePhotoId || ''),
          revision: String(p.profileRevision || ''),
        });
        message('');
      },
      error,
    );
    return () => {
      live = false;
      stop();
    };
  }, [uid, attempt]);
  return { data, notice, reload: () => retry((n) => n + 1) };
}

async function request(uid: string, route: 'photo' | 'update', body: object, signal?: AbortSignal) {
  const base = process.env.EXPO_PUBLIC_VERIFICATION_API_URL?.trim().replace(/\/+$/, '');
  if (!base || !/^https:\/\/[a-z0-9.-]+$/i.test(base)) throw Error('Check the backend address.');
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) throw Error('Sign in again.');
  const token = await getIdToken(user);
  if (auth.currentUser?.uid !== uid || signal?.aborted) throw Error('Session changed.');
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, 145000);
  signal?.addEventListener('abort', stop);
  try {
    const res = await fetch(base + '/v1/profile/' + route, {
      method: 'POST',
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect: 'error',
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    });
    if (res.status === 409)
      throw Error(
        'Your account changed. Cancel and reopen Edit Profile to see the latest version.',
      );
    if (res.status === 401 || res.status === 403)
      throw Error('Sign in again with your approved account.');
    if (res.status === 413 || res.status === 422)
      throw Error('Choose a JPEG, PNG or WebP photo up to 3 MB and 25 megapixels.');
    if (res.status === 404)
      throw Error('The profile service is unavailable. Check the Render deployment.');
    if (res.status === 429) throw Error('Please wait a few minutes before retrying.');
    if (!res.ok) throw Error('Check your profile before trying again.');
    const result = await res.json();
    if (auth.currentUser?.uid !== uid) throw Error('Session changed.');
    return result;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
export async function avatar(uid: string, signal: AbortSignal) {
  const result = await request(uid, 'photo', {}, signal);
  if (typeof result?.jpeg !== 'string' || !result.jpeg.startsWith('/9j/'))
    throw Error('Photo unavailable');
  return 'data:image/jpeg;base64,' + result.jpeg;
}
export async function saveProfile(uid: string, base: ProfileData, edits: Edits) {
  const displayName = edits.displayName.trim();
  const phoneNumber = edits.phoneNumber.replace(/[\s()-]/g, '');
  if (!displayName || displayName.length > 100)
    throw Error('Enter your full name (up to 100 characters).');
  if (phoneNumber && !/^\+?[0-9]{7,15}$/.test(phoneNumber))
    throw Error('Enter 7–15 digits with an optional leading +, or leave the phone number blank.');
  const photo = edits.uri ? await photoFile(edits.uri).base64() : undefined;
  const result = await request(uid, 'update', {
    displayName,
    phoneNumber,
    location: edits.location.trim(),
    photo,
    expectedName: base.displayName,
    revision: base.revision,
  });
  if (!result?.revision) throw Error('Check your profile before trying again.');
}
