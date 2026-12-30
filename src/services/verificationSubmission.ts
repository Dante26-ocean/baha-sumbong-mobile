import { getIdToken } from '@react-native-firebase/auth';
import { fetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import { auth } from './firebase';

export class SubmissionError extends Error {}

const advice: Record<number, string> = {
  401: 'Sign out and sign in again with Google.',
  403: 'Use your verified resident Google account.',
  409: 'Your registration status changed. Return to login and check your account.',
  413: 'Choose a photo up to 8 MB.',
  422: 'Choose a single JPEG, PNG or WebP photo up to 25 megapixels.',
  429: 'Too many attempts. Please wait a few minutes before trying again.',
  502: 'The photo upload failed. Please try again later.',
};

export async function submitCertificate(uid: string, uri: string, signal: AbortSignal) {
  const base = process.env.EXPO_PUBLIC_VERIFICATION_API_URL?.trim().replace(/\/+$/, '');
  if (!base || !/^https:\/\/[a-z0-9.-]+$/i.test(base)) {
    throw new SubmissionError('The verification service is not configured yet.');
  }
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) throw new SubmissionError(advice[403]);
  if (!/^(file|content):\/\//i.test(uri)) throw new SubmissionError('Select a local photo.');
  const file = new File(uri);
  if (!file.exists || !file.size) throw new SubmissionError('Select the photo again.');
  if (file.size > 8 * 1024 * 1024) throw new SubmissionError(advice[413]);
  const token = await getIdToken(user);
  if (signal.aborted || auth.currentUser?.uid !== uid) throw new SubmissionError(advice[401]);

  const response = await fetch(base + '/v1/verification', {
    method: 'POST',
    body: file,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/octet-stream' },
    credentials: 'omit',
    redirect: 'error',
    signal,
  });

  if (response.status !== 201) {
    throw new SubmissionError(advice[response.status] ||
      'We could not confirm submission. Check your account status before retrying.');
  }
  const result = await response.json();
  if (result?.status !== 'pending') throw new SubmissionError('Check your registration status.');
  // The existing authenticated profile listener drives navigation on a server update.
}
