import { notifyAdmins } from './notifications.js';
import { mountProfile } from './profile.js';
import { mountReports } from './reports.js';
import { mountReview } from './admin.js';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { FieldValue } from 'firebase-admin/firestore';
import sharp from 'sharp';

class Rejected extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function eligible(uid, profile, previous) {
  if (!profile || profile.uid !== uid || profile.role !== 'resident') {
    throw new Rejected(403, 'resident_required');
  }
  if (profile.verificationStatus === 'not_submitted' && !previous) return;
  if (
    profile.verificationStatus === 'rejected' &&
    previous?.status === 'rejected' &&
    previous.residentId === uid
  )
    return;
  throw new Rejected(409, 'check_status');
}

async function prepareImage(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Rejected(400, 'missing_photo');
  try {
    const image = sharp(buffer, { limitInputPixels: 25000000, failOn: 'warning' });
    const meta = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format) || (meta.pages ?? 1) !== 1) {
      throw new Error('Unsupported image');
    }
    // Re-encode a single still image, applying orientation and omitting EXIF and GPS.
    return await image
      .rotate()
      .resize(2200, 2200, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch {
    throw new Rejected(422, 'invalid_photo');
  }
}

export function createApi({ db, verify, storage, loadCertificate, reportStorage, profileStorage }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/health', (_req, res) => res.json({ ok: true }));

  async function authenticate(req, res, next) {
    const token = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '')?.[1];
    if (!token) throw new Rejected(401, 'sign_in_required');
    let identity;
    try {
      identity = await verify(token);
    } catch {
      throw new Rejected(401, 'sign_in_required');
    }
    if (
      !identity.uid ||
      identity.email_verified !== true ||
      identity.firebase?.sign_in_provider !== 'google.com'
    ) {
      throw new Rejected(403, 'verified_google_required');
    }
    res.locals.uid = identity.uid;
    next();
  }

  const limit = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 8,
    keyGenerator: (_req, res) => res.locals.uid,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'try_later' },
  });

  // Only two simultaneous images per instance to bound memory on small servers.
  let active = 0;
  function capacity(_req, res, next) {
    if (active >= 2) throw new Rejected(503, 'try_later');
    active++;
    res.once('close', () => {
      active--;
    });
    next();
  }

  async function removeUnused(uid, id) {
    try {
      await storage.remove(uid, id);
    } catch {
      console.warn('Certificate cleanup needed for asset', id);
    }
  }

  app.post(
    '/v1/verification',
    authenticate,
    limit,
    capacity,
    express.raw({ type: 'application/octet-stream', limit: '8mb', inflate: false }),
    async (req, res) => {
      const { uid } = res.locals;
      const user = db.collection('users').doc(uid);
      const request = db.collection('verificationRequests').doc(uid);
      const [profile, previous] = await db.getAll(user, request);
      eligible(uid, profile.data(), previous.data());
      const jpeg = await prepareImage(req.body);
      const certificateId = randomUUID();
      if (req.destroyed && !req.complete) return;
      try {
        await storage.upload(uid, certificateId, jpeg);
      } catch {
        await removeUnused(uid, certificateId);
        throw new Rejected(502, 'upload_failed');
      }

      let oldId;
      try {
        oldId = await db.runTransaction(async (tx) => {
          const [current, prior] = await tx.getAll(user, request);
          eligible(uid, current.data(), prior.data());
          await notifyAdmins(tx, db, prior.exists ? 'resubmission' : 'verification', uid);
          tx.set(request, {
            residentId: uid,
            certificateId,
            status: 'pending',
            submittedAt: FieldValue.serverTimestamp(),
          });
          tx.update(user, { verificationStatus: 'pending' });
          return prior.data()?.certificateId;
        });
      } catch (error) {
        // A timeout may occur after a successful commit. Never delete an asset
        // on an uncertain result. Reconcile it against the current request.
        if (error instanceof Rejected) {
          await removeUnused(uid, certificateId);
          throw error;
        }
        const confirmed = await request.get().catch(() => null);
        if (confirmed?.data()?.certificateId !== certificateId) {
          console.warn('Check unconfirmed certificate asset', certificateId);
          throw new Rejected(503, 'check_status');
        }
      }
      if (oldId && /^[a-f0-9-]{36}$/.test(oldId) && oldId !== certificateId) {
        await removeUnused(uid, oldId);
      }
      res.status(201).json({ status: 'pending' });
    },
  );

  app.post(
    '/v1/support',
    authenticate,
    rateLimit({
      windowMs: 600000,
      limit: 12,
      keyGenerator: (_, res) => res.locals.uid,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
    express.json({ limit: '8kb', inflate: false }),
    async (req, res) => {
      const { uid } = res.locals;
      const { id, message } = req.body ?? {};
      if (
        typeof id !== 'string' ||
        !/^[a-zA-Z0-9]{20}$/.test(id) ||
        typeof message !== 'string' ||
        message.trim().length < 10 ||
        message.length > 1000
      )
        throw new Rejected(400, 'invalid_request');
      const ticket = db.collection('supportRequests').doc(id);
      const account = db.collection('users').doc(uid);
      await db.runTransaction(async (tx) => {
        const [profile, existing] = await tx.getAll(account, ticket);
        const u = profile.data();
        if (u?.role !== 'resident' || u.uid !== uid || u.verificationStatus !== 'approved')
          throw new Rejected(403, 'approval_required');
        if (existing.exists) {
          if (existing.data().residentId === uid && existing.data().message === message.trim())
            return;
          throw new Rejected(409, 'refresh_required');
        }
        await notifyAdmins(tx, db, 'support_request', id);
        tx.create(ticket, {
          residentId: uid,
          message: message.trim(),
          createdAt: FieldValue.serverTimestamp(),
          status: 'open',
        });
      });
      res.status(201).json({ id, status: 'received' });
    },
  );

  mountProfile(app, { db, Rejected, authenticate, capacity, prepareImage, profileStorage });
  mountReports(app, { db, Rejected, authenticate, capacity, prepareImage, reportStorage });
  mountReview(app, { db, verify, Rejected, loadCertificate, reportStorage, capacity });

  app.use((err, _req, res, _next) => {
    if (err instanceof Rejected) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'photo_too_large' });
    if (err.status === 415) return res.status(415).json({ error: 'unsupported_encoding' });
    console.error(
      'Verification service error',
      typeof err.code === 'number' ? err.code : 'unknown',
    );
    res.status(503).json({ error: 'try_later' });
  });
  return app;
}
