import { useEffect, useState } from 'react';
import { getIdToken } from '@react-native-firebase/auth';
import { collection, onSnapshot, query, where } from '@react-native-firebase/firestore';
import { fetch } from 'expo/fetch';
import { auth, db } from './firebase';

export type Review = {
  residentId: string;
  certificateId: string;
  name: string;
  email: string;
  phone: string;
  submitted: number;
  status: 'pending' | 'approved' | 'rejected';
  archived: boolean;
};
export type Report = {
  title: string;
  name: string;
  level: string;
  photos: number;
  residentId: string;
  id: string;
  problem: string;
  description: string;
  location: string;
  lat: number;
  lng: number;
  created: number;
  rejectionReason?: string;
  status: 'pending' | 'in_progress' | 'resolved' | 'rejected';
};
export type Action = 'preview' | 'approve' | 'reject' | 'archive' | 'restore';

export async function reviewAction(
  operator: string,
  item: Review,
  action: Action,
  cancel?: AbortSignal,
) {
  const base = process.env.EXPO_PUBLIC_VERIFICATION_API_URL?.trim().replace(/\/+$/, '');
  if (!base || !/^https:\/\/[a-z0-9.-]+$/i.test(base))
    throw Error('Check the verification API address.');
  const user = auth.currentUser;
  if (!user || user.uid !== operator) throw Error('Sign in again.');
  const token = await getIdToken(user);
  if (auth.currentUser?.uid !== operator) throw Error('Session changed.');
  const { residentId, certificateId, status, archived } = item;
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (cancel?.aborted) stop();
  cancel?.addEventListener('abort', stop);
  const timer = setTimeout(stop, 100000);
  try {
    const response = await fetch(base + '/v1/admin/verification/' + action, {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      signal: controller.signal,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ residentId, certificateId, status, archived }),
    });
    if (response.status === 409)
      throw Error('This submission changed. Reopen the current request.');
    if (response.status === 401 || response.status === 403)
      throw Error('Sign in again as an administrator.');
    if (response.status === 404)
      throw Error('Check that the administrator API is deployed on Render.');
    if (!response.ok) throw Error('Service unavailable. Check the request again shortly.');
    const data = await response.json();
    if (auth.currentUser?.uid !== operator) throw Error('Session changed.');
    if (action === 'preview' && typeof data.jpeg === 'string' && data.jpeg.startsWith('/9j/')) {
      return 'data:image/jpeg;base64,' + data.jpeg;
    }
    if (
      (action === 'approve' && data.status === 'approved') ||
      (action === 'reject' && data.status === 'rejected') ||
      (action === 'archive' && data.archived === true) ||
      (action === 'restore' && data.archived === false)
    )
      return '';
    throw Error('Unexpected response. Check the current request.');
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener('abort', stop);
  }
}

type Resident = Pick<Review, 'name' | 'email' | 'phone'>;
type Submission = Omit<Review, keyof Resident>;
export function useAdminData(uid: string, refresh: number) {
  const [requests, setRequests] = useState<Review[]>([]);
  const [names, setNames] = useState(new Map<string, string>());
  const [reports, setReports] = useState<Report[]>([]);
  const [reviewState, setReview] = useState('Loading requests…');
  const [reportState, setReport] = useState('Loading reports…');
  useEffect(() => {
    let active = true;
    let unavailable = false;
    let people: Map<string, Resident> | undefined;
    let entries: Submission[] | undefined;
    const current = () => active && auth.currentUser?.uid === uid;
    function join() {
      if (unavailable || !current() || !people || !entries) return;
      const users = people;
      setRequests(
        entries
          .map((row) => ({
            ...row,
            ...(users.get(row.residentId) ?? { name: 'Profile unavailable', email: '', phone: '' }),
          }))
          .sort((a, b) => b.submitted - a.submitted),
      );
      setReview('');
    }
    function failed() {
      if (!current()) return;
      unavailable = true;
      setReview('Could not load requests. Check your connection and account.');
      setRequests([]);
      setNames(new Map());
    }
    const options = { includeMetadataChanges: true };
    const stopUsers = onSnapshot(
      query(collection(db, 'users'), where('role', '==', 'resident')),
      options,
      (snap) => {
        if (!current()) return;
        if (snap.metadata.fromCache) {
          setReview('Waiting for a server connection…');
          return;
        }
        people = new Map();
        for (const doc of snap.docs) {
          const d = doc.data();
          if (d.uid === doc.id)
            people.set(doc.id, {
              name: String(d.displayName || 'Resident'),
              email: String(d.email || ''),
              phone: String(d.phoneNumber || ''),
            });
        }
        setNames(new Map(Array.from(people, ([key, value]) => [key, value.name])));
        join();
      },
      failed,
    );
    const stopRequests = onSnapshot(
      collection(db, 'verificationRequests'),
      options,
      (snap) => {
        if (!current()) return;
        if (snap.metadata.fromCache) {
          setReview('Waiting for a server connection…');
          return;
        }
        entries = [];
        for (const doc of snap.docs) {
          const d = doc.data();
          if (
            d.residentId !== doc.id ||
            typeof d.certificateId !== 'string' ||
            !['pending', 'approved', 'rejected'].includes(d.status)
          )
            continue;
          entries.push({
            residentId: doc.id,
            certificateId: d.certificateId,
            submitted: d.submittedAt?.toMillis?.() || 0,
            status: d.status,
            archived: d.archived === true,
          });
        }
        join();
      },
      failed,
    );
    const stopReports = onSnapshot(
      collection(db, 'reports'),
      options,
      (snap) => {
        if (!current()) return;
        if (snap.metadata.fromCache) {
          setReport('Waiting for live reports…');
          return;
        }
        const rows: Report[] = [];
        for (const doc of snap.docs) {
          const d = doc.data();
          if (!['pending', 'in_progress', 'resolved', 'rejected'].includes(d.status)) continue;
          const raw = String(d.description || '');
          const fields = /^([^\n]{1,40})\nLevel: (Minor issue|Medium|High)\n/.exec(raw);
          rows.push({
            id: doc.id,
            residentId: String(d.residentId || ''),
            name: '',
            title: fields?.[1] ?? String(d.problemType || 'Others'),
            level: fields?.[2] ?? '',
            photos: Array.isArray(d.photoIds) ? Math.min(d.photoIds.length, 3) : 0,
            problem: String(d.problemType || 'Others'),
            description: raw.slice(fields?.[0].length ?? 0),
            location: String(d.locationDescription || ''),
            lat: d.latitude,
            lng: d.longitude,
            created: d.createdAt?.toMillis?.() || 0,
            rejectionReason: typeof d.rejectionReason === 'string' ? d.rejectionReason : undefined,
            status: d.status,
          });
        }
        setReports(rows.sort((a, b) => b.created - a.created));
        setReport('');
      },
      () => {
        if (current()) {
          setReport('Could not load reports.');
          setReports([]);
        }
      },
    );
    return () => {
      active = false;
      stopUsers();
      stopRequests();
      stopReports();
    };
  }, [uid, refresh]);
  return {
    requests,
    residentNames: names,
    reports: reports.map((r) => ({
      ...r,
      name: names.get(r.residentId) ?? 'Resident unavailable',
    })),
    reviewState,
    reportState,
  };
}

export function nextStatus(report: Report) {
  return report.status === 'pending'
    ? 'in_progress'
    : report.status === 'in_progress'
      ? 'resolved'
      : null;
}
export async function manageReport(
  uid: string,
  report: Report,
  index: number | null,
  signal?: AbortSignal,
  rejectionReason?: string,
) {
  const base = process.env.EXPO_PUBLIC_VERIFICATION_API_URL?.trim().replace(/\/+$/, '');
  if (!base || !/^https:\/\/[a-z0-9.-]+$/i.test(base)) throw Error('Check the backend address.');
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw Error('Sign in as administrator again.');
  const token = await getIdToken(user);
  if (signal?.aborted || auth.currentUser?.uid !== uid) throw Error('Session changed.');
  const status = rejectionReason === undefined ? nextStatus(report) : 'rejected';
  if (
    rejectionReason !== undefined &&
    (report.status !== 'pending' ||
      !/[\p{L}\p{N}]/u.test(rejectionReason) ||
      rejectionReason.length > 500)
  )
    throw Error('Enter a reason of up to 500 characters.');
  const update = index === null;
  if (update && !status) throw Error('No further change is available.');
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop);
  const timer = setTimeout(stop, 105000);
  try {
    const response = await fetch(base + '/v1/admin/reports/' + (update ? 'status' : 'photo'), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(
        update
          ? { id: report.id, expected: report.status, status, rejectionReason }
          : { id: report.id, index },
      ),
      redirect: 'error',
      credentials: 'omit',
      signal: controller.signal,
    });
    if (response.status === 409)
      throw Error('Another administrator updated this report. Check its current status.');
    if (response.status === 401 || response.status === 403)
      throw Error('Sign in again as an administrator.');
    if (!response.ok)
      throw Error(update ? 'Refresh the report before trying again.' : 'Photo unavailable.');
    const data = await response.json();
    if (auth.currentUser?.uid !== uid) throw Error('Session changed.');
    if (update && data?.id === report.id && data.status === status) return '';
    if (!update && typeof data?.jpeg === 'string' && data.jpeg.startsWith('/9j/'))
      return 'data:image/jpeg;base64,' + data.jpeg;
    throw Error('Check the latest report.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
