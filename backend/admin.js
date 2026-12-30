import { FieldValue } from 'firebase-admin/firestore';
import { notifyResident } from './notifications.js';
import { readReportEvidence } from './reports.js';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { v2 as cloudinary } from 'cloudinary';

// Only the server sees the signed Cloudinary URL. Never return it to the device.
export async function readCertificate(uid, certificateId) {
  const owner = Buffer.from(uid).toString('base64url');
  const url = cloudinary.url(
    'bahasumbong-mobile/certificates/' + owner + '/' + certificateId + '.jpg',
    {
      resource_type: 'image',
      type: 'authenticated',
      secure: true,
      sign_url: true,
    },
  );
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') {
    await response.body?.cancel();
    throw new Error('Certificate unavailable');
  }
  const parts = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 12 * 1024 * 1024) throw new Error('Certificate too large');
    parts.push(chunk);
  }
  const jpeg = Buffer.concat(parts);
  if (jpeg[0] !== 255 || jpeg[1] !== 216) throw new Error('Invalid image');
  return jpeg;
}

export function mountReview(
  app,
  { db, verify, Rejected, reportStorage, capacity, loadCertificate = readCertificate },
) {
  const router = express.Router();
  const isAdmin = (profile, uid) => profile?.role === 'admin' && profile.uid === uid;
  router.use(async (req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '')?.[1];
    if (!token) throw new Rejected(401, 'sign_in_required');
    let identity;
    try {
      identity = await verify(token);
    } catch {
      throw new Rejected(401, 'sign_in_required');
    }
    if (!identity?.uid || identity.firebase?.sign_in_provider !== 'password') {
      throw new Rejected(403, 'admin_required');
    }
    const admin = db.collection('users').doc(identity.uid);
    if (!isAdmin((await admin.get()).data(), identity.uid))
      throw new Rejected(403, 'admin_required');
    res.locals.admin = admin;
    next();
  });
  router.use(
    rateLimit({
      windowMs: 60000,
      limit: 60,
      keyGenerator: (_req, res) => res.locals.admin.id,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
  );
  router.use(express.json({ limit: '8kb', inflate: false }));
  router.post('/verification/:action', async (req, res) => {
    const { action } = req.params;
    const { residentId, certificateId, status, archived } = req.body ?? {};
    if (
      !['preview', 'approve', 'reject', 'archive', 'restore'].includes(action) ||
      typeof residentId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(residentId) ||
      typeof certificateId !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(certificateId) ||
      !['pending', 'approved', 'rejected'].includes(status) ||
      typeof archived !== 'boolean'
    ) {
      throw new Rejected(400, 'invalid_review');
    }
    const user = db.collection('users').doc(residentId);
    const request = db.collection('verificationRequests').doc(residentId);
    const admin = res.locals.admin;
    // Bind all actions to the exact submission and status displayed on the phone.
    const result = await db.runTransaction(async (tx) => {
      const [operator, profile, submission] = await tx.getAll(admin, user, request);
      if (!isAdmin(operator.data(), admin.id)) throw new Rejected(403, 'admin_required');
      const resident = profile.data();
      const current = submission.data();
      if (
        resident?.role !== 'resident' ||
        resident.uid !== residentId ||
        current?.residentId !== residentId ||
        current.certificateId !== certificateId ||
        current.status !== status ||
        resident.verificationStatus !== status ||
        (current.archived ?? false) !== archived
      )
        throw new Rejected(409, 'refresh_required');
      if (action === 'preview') return null;
      if (action === 'archive' || action === 'restore') {
        const value = action === 'archive';
        if (archived === value) throw new Rejected(409, 'refresh_required');
        tx.update(request, { archived: value });
        return { archived: value };
      }
      if (archived || status !== 'pending') throw new Rejected(409, 'refresh_required');
      const decision = action === 'approve' ? 'approved' : 'rejected';
      if (decision === 'approved') notifyResident(tx, db, residentId, 'approved', '');
      tx.update(request, { status: decision });
      tx.update(user, { verificationStatus: decision });
      return { status: decision };
    });
    if (result) return res.json(result);
    try {
      const jpeg = await loadCertificate(residentId, certificateId);
      res.json({ jpeg: jpeg.toString('base64') });
    } catch {
      throw new Rejected(502, 'certificate_unavailable');
    }
  });

  router.post('/reports/photo', capacity, async (req, res) => {
    const { id, index } = req.body ?? {};
    if (
      typeof id !== 'string' ||
      !/^[a-zA-Z0-9]{20}$/.test(id) ||
      !Number.isInteger(index) ||
      index < 0 ||
      index > 2
    )
      throw new Rejected(400, 'invalid_photo');
    const report = (await db.collection('reports').doc(id).get()).data();
    if (!report) throw new Rejected(404, 'report_missing');
    let bytes;
    try {
      bytes = await readReportEvidence(id, report, index, reportStorage);
    } catch {
      throw new Rejected(502, 'photo_unavailable');
    }
    if (!bytes) throw new Rejected(404, 'photo_missing');
    res.json({ jpeg: bytes.toString('base64') });
  });

  router.post('/support/reply', async (req, res) => {
    const { id, message } = req.body ?? {};
    if (
      typeof id !== 'string' ||
      !/^[a-zA-Z0-9]{20}$/.test(id) ||
      typeof message !== 'string' ||
      message.trim().length < 10 ||
      message.length > 1000
    )
      throw new Rejected(400, 'invalid_reply');
    const operator = res.locals.admin;
    const ticket = db.collection('supportRequests').doc(id);
    await db.runTransaction(async (tx) => {
      const [account, snapshot] = await tx.getAll(operator, ticket);
      if (!isAdmin(account.data(), operator.id)) throw new Rejected(403, 'admin_required');
      const row = snapshot.data();
      if (
        row?.status !== 'open' ||
        typeof row.residentId !== 'string' ||
        !row.residentId ||
        row.residentId.includes('/')
      )
        throw new Rejected(409, 'refresh_required');
      notifyResident(tx, db, row.residentId, 'support_reply', id);
      tx.update(ticket, {
        reply: message.trim(),
        status: 'answered',
        repliedAt: FieldValue.serverTimestamp(),
      });
    });
    res.json({ id, status: 'answered' });
  });
  router.post('/reports/status', async (req, res) => {
    const { id, expected, status, rejectionReason } = req.body ?? {};
    const reason = typeof rejectionReason === 'string' ? rejectionReason.trim() : '';
    if (status === 'rejected' && (!/[\p{L}\p{N}]/u.test(reason) || reason.length > 500))
      throw new Rejected(400, 'reason_required');
    if (
      typeof id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(id) ||
      !(
        (expected === 'pending' && ['in_progress', 'rejected'].includes(status)) ||
        (expected === 'in_progress' && status === 'resolved')
      )
    )
      throw new Rejected(400, 'invalid_transition');
    const operator = res.locals.admin;
    const report = db.collection('reports').doc(id);
    await db.runTransaction(async (tx) => {
      const [account, entry] = await tx.getAll(operator, report);
      if (!isAdmin(account.data(), operator.id)) throw new Rejected(403, 'admin_required');
      if (!entry.exists) throw new Rejected(404, 'report_missing');
      if (entry.data().status !== expected) throw new Rejected(409, 'refresh_required');
      notifyResident(tx, db, entry.data().residentId, status, id);
      tx.update(report, status === 'rejected' ? { status, rejectionReason: reason } : { status });
    });
    res.json({ id, status });
  });
  app.use('/v1/admin', router);
}
