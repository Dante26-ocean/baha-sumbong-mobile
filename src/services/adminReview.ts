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
  id: string;
  problem: string;
  description: string;
  location: string;
  lat: number;
  lng: number;
  created: number;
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
          rows.push({
            id: doc.id,
            problem: String(d.problemType || 'Others'),
            description: String(d.description || ''),
            location: String(d.locationDescription || ''),
            lat: d.latitude,
            lng: d.longitude,
            created: d.createdAt?.toMillis?.() || 0,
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
  return { requests, reports, reviewState, reportState };
}
