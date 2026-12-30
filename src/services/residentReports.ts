import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from '@react-native-firebase/firestore';
import { getIdToken } from '@react-native-firebase/auth';
import { File } from 'expo-file-system';
import { fetch } from 'expo/fetch';
import { auth, db } from './firebase';

export type Point = { lat: number; lng: number };
export const problems = [
  'Flooding',
  'Blocked Drainage',
  'Damaged Drainage',
  'Overflowing Water',
  'Others',
] as const;
export const levels = ['Minor issue', 'Medium', 'High'] as const;
export type Draft = {
  point: Point | null;
  address: string;
  problem: string;
  title: string;
  level: string;
  description: string;
  photos: string[];
};
export const blank: Draft = {
  point: null,
  address: '',
  problem: '',
  title: '',
  level: '',
  description: '',
  photos: [],
};
export const prefix = (d: Draft) => d.title.trim() + '\nLevel: ' + d.level + '\n';
export type MyReport = Point & {
  id: string;
  address: string;
  problem: string;
  title: string;
  level: string;
  description: string;
  count: number;
  created: number;
  rejectionReason?: string;
  status: 'pending' | 'in_progress' | 'resolved' | 'rejected';
};
export function useMyReports(uid: string) {
  const [rows, setRows] = useState<MyReport[]>([]);
  const [notice, setNotice] = useState('Loading reports…');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setNotice('Loading reports…');
    const own = query(collection(db, 'reports'), where('residentId', '==', uid));
    return onSnapshot(
      own,
      { includeMetadataChanges: true },
      (snap) => {
        if (auth.currentUser?.uid !== uid) return;
        if (snap.metadata.fromCache) {
          setNotice('Waiting for a connection…');
          return;
        }
        const reports: MyReport[] = [];
        for (const entry of snap.docs) {
          const r = entry.data();
          if (
            r.residentId !== uid ||
            !['pending', 'in_progress', 'resolved', 'rejected'].includes(r.status)
          )
            continue;
          const raw = String(r.description ?? '');
          const parts = /^([^\n]{1,40})\nLevel: (Minor issue|Medium|High)\n/.exec(raw);
          reports.push({
            id: entry.id,
            problem: String(r.problemType),
            title: parts?.[1] ?? String(r.problemType),
            level: parts?.[2] ?? '',
            description: raw.slice(parts?.[0].length ?? 0),
            address: String(r.locationDescription ?? ''),
            lat: r.latitude,
            lng: r.longitude,
            status: r.status,
            rejectionReason: typeof r.rejectionReason === 'string' ? r.rejectionReason : undefined,
            created: r.createdAt?.toMillis?.() ?? 0,
            count: Array.isArray(r.photoIds) ? Math.min(3, r.photoIds.length) : 0,
          });
        }
        setRows(reports.sort((a, b) => b.created - a.created));
        setNotice('');
      },
      () => {
        setRows([]);
        setNotice('Unable to load reports. Please retry.');
      },
    );
  }, [uid, retry]);
  return { rows, notice, reload: () => setRetry((n) => n + 1) };
}

const messages: Record<number, string> = {
  401: 'Sign in again to continue.',
  403: 'An approved resident account is required.',
  409: 'Check My Reports for an existing submission.',
  413: 'Select photos up to 3 MB each.',
  422: 'Use JPEG, PNG or WebP photos up to 25 megapixels.',
  429: 'Please wait a few minutes before trying again.',
  502: 'The image service is unavailable. Please retry shortly.',
};
async function api(uid: string, route: string, body: object, signal?: AbortSignal) {
  const base = process.env.EXPO_PUBLIC_VERIFICATION_API_URL?.trim().replace(/\/+$/, '');
  if (!base || !/^https:\/\/[a-z0-9.-]+$/i.test(base)) throw Error('Check the backend address.');
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) throw Error(messages[401]);
  const token = await getIdToken(user);
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (signal?.aborted || auth.currentUser?.uid !== uid) throw Error(messages[401]);
  signal?.addEventListener('abort', stop);
  const timer = setTimeout(stop, route ? 95000 : 210000);
  try {
    const response = await fetch(base + '/v1/reports' + route, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(body),
      credentials: 'omit',
      redirect: 'error',
    });
    if (auth.currentUser?.uid !== uid) throw Error(messages[401]);
    if (!response.ok) throw Error(messages[response.status] ?? 'Check My Reports before retrying.');
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
export const newReportId = () => doc(collection(db, 'reports')).id;
export function photoFile(uri: string) {
  if (!/^(file|content):\/\//.test(uri)) throw Error('Please select a local photo.');
  const file = new File(uri);
  if (!file.exists || !file.size) throw Error('Please select your photo again.');
  if (file.size > 3145728) throw Error(messages[413]);
  return file;
}
export async function sendReport(uid: string, id: string, d: Draft) {
  const photos: string[] = [];
  for (const uri of d.photos) photos.push(await photoFile(uri).base64());
  const result = await api(uid, '', {
    id,
    latitude: d.point?.lat,
    longitude: d.point?.lng,
    locationDescription: d.address.trim(),
    problemType: d.problem,
    description: prefix(d) + d.description.trim(),
    photos,
  });
  if (result?.id !== id) throw Error('Check My Reports before retrying.');
}
export async function fetchPhoto(
  uid: string,
  id: string,
  index: number,
  thumbnail: boolean,
  signal: AbortSignal,
) {
  const data = await api(uid, '/photo', { id, index, thumbnail }, signal);
  if (typeof data?.jpeg !== 'string') throw Error('Missing photo.');
  return 'data:image/jpeg;base64,' + data.jpeg;
}
