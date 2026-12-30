import { notifyAdmins } from './notifications.js';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { FieldValue } from 'firebase-admin/firestore';
import { v2 as cloudinary } from 'cloudinary';
import sharp from 'sharp';

const types = ['Flooding', 'Blocked Drainage', 'Damaged Drainage', 'Overflowing Water', 'Others'];
const limit = 3 * 1024 * 1024;
const imageOptions = { resource_type: 'image', type: 'authenticated' };
const path = (uid, id, photo) =>
  ['bahasumbong-mobile', 'reports', Buffer.from(uid).toString('base64url'), id, photo].join('/');
export const store = {
  upload(key, bytes) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          ...imageOptions,
          public_id: key,
          overwrite: false,
          timeout: 45000,
          disable_promises: true,
        },
        (err, r) => {
          if (
            err ||
            !r ||
            r.existing ||
            r.public_id !== key ||
            r.type !== 'authenticated' ||
            r.format !== 'jpg'
          )
            reject(Error('Upload failed'));
          else resolve();
        },
      );
      stream.on('error', reject);
      stream.end(bytes);
    });
  },
  async remove(key) {
    const r = await cloudinary.uploader.destroy(key, {
      ...imageOptions,
      invalidate: true,
      timeout: 10000,
    });
    if (!['ok', 'not found'].includes(r.result)) throw Error('Cleanup failed');
  },
  async read(key) {
    const url = cloudinary.url(key + '.jpg', { ...imageOptions, secure: true, sign_url: true });
    const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
    if (!r.ok || !r.headers.get('content-type')?.startsWith('image/jpeg') || !r.body)
      throw Error('Missing photo');
    const chunks = [];
    let size = 0;
    for await (const chunk of r.body) {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) throw Error('Oversize photo');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  },
};

export function mountReports(
  app,
  { db, Rejected, authenticate, capacity, prepareImage, reportStorage = store },
) {
  function approved(uid, p) {
    if (p?.uid !== uid || p.role !== 'resident' || p.verificationStatus !== 'approved')
      throw new Rejected(403, 'approval_required');
  }
  function checkId(id) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9]{20}$/.test(id))
      throw new Rejected(400, 'invalid_id');
  }
  const throttle = (count) =>
    rateLimit({
      windowMs: 600000,
      limit: count,
      keyGenerator: (_req, res) => res.locals.uid,
      legacyHeaders: false,
      standardHeaders: 'draft-7',
      message: { error: 'try_later' },
    });
  app.post(
    '/v1/reports',
    authenticate,
    throttle(12),
    capacity,
    express.json({ limit: '13mb', inflate: false }),
    async (req, res) => {
      const { uid } = res.locals;
      const { id, problemType, description, locationDescription, latitude, longitude, photos } =
        req.body ?? {};
      checkId(id);
      if (
        !types.includes(problemType) ||
        typeof description !== 'string' ||
        description.trim().length < 10 ||
        description.length > 1000 ||
        typeof locationDescription !== 'string' ||
        !locationDescription.trim() ||
        locationDescription.length > 300 ||
        !Number.isFinite(latitude) ||
        Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) ||
        Math.abs(longitude) > 180 ||
        !Array.isArray(photos) ||
        !photos.length ||
        photos.length > 3
      )
        throw new Rejected(400, 'invalid_report');
      const user = db.collection('users').doc(uid);
      const report = db.collection('reports').doc(id);
      const values = {
        residentId: uid,
        problemType,
        description: description.trim(),
        locationDescription: locationDescription.trim(),
        latitude,
        longitude,
      };
      function existing([account, document]) {
        approved(uid, account.data());
        if (!document.exists) return false;
        const old = document.data();
        if (
          Object.keys(values).some((k) => old[k] !== values[k]) ||
          old.photoIds?.length !== photos.length
        )
          throw new Rejected(409, 'id_conflict');
        return true;
      }
      if (existing(await db.getAll(user, report))) return res.json({ id });
      const photoIds = [];
      async function clean() {
        for (const photo of photoIds) {
          try {
            await reportStorage.remove(path(uid, id, photo));
          } catch {
            console.warn('Report image needs cleanup', photo);
          }
        }
      }
      try {
        for (const photo of photos) {
          if (
            typeof photo !== 'string' ||
            !photo.length ||
            photo.length % 4 ||
            photo.length > (limit * 4) / 3 ||
            /[^a-zA-Z0-9+/=]/.test(photo)
          )
            throw new Rejected(422, 'invalid_photo');
          const raw = Buffer.from(photo, 'base64');
          if (raw.toString('base64') !== photo) throw new Rejected(422, 'invalid_photo');
          const bytes = await prepareImage(raw);
          const key = randomUUID();
          photoIds.push(key);
          await reportStorage.upload(path(uid, id, key), bytes);
        }
      } catch (e) {
        await clean();
        throw e instanceof Rejected ? e : new Rejected(502, 'upload_failed');
      }
      let created;
      try {
        created = await db.runTransaction(async (tx) => {
          if (existing(await tx.getAll(user, report))) return false;
          await notifyAdmins(tx, db, 'report', id);
          tx.create(report, {
            ...values,
            photoIds,
            status: 'pending',
            createdAt: FieldValue.serverTimestamp(),
          });
          return true;
        });
      } catch (e) {
        if (e instanceof Rejected) {
          await clean();
          throw e;
        }
        // A timeout can occur after commit. Never remove an image until the outcome is known.
        const current = await report.get().catch(() => null);
        if (current?.data()?.photoIds?.[0] !== photoIds[0]) {
          console.warn('Check report commit', id, photoIds);
          throw new Rejected(503, 'check_status');
        }
        created = true;
      }
      if (!created) await clean();
      res.status(created ? 201 : 200).json({ id });
    },
  );
  app.post(
    '/v1/reports/photo',
    authenticate,
    throttle(120),
    capacity,
    express.json({ limit: '2kb' }),
    async (req, res) => {
      const { uid } = res.locals;
      const { id, index, thumbnail } = req.body ?? {};
      checkId(id);
      if (!Number.isInteger(index) || index < 0 || index > 2)
        throw new Rejected(400, 'invalid_index');
      const [profile, doc] = await db.getAll(
        db.collection('users').doc(uid),
        db.collection('reports').doc(id),
      );
      approved(uid, profile.data());
      const data = doc.data();
      const photo = data?.photoIds?.[index];
      if (data?.residentId !== uid || typeof photo !== 'string' || !/^[0-9a-f-]{36}$/.test(photo))
        throw new Rejected(404, 'missing_photo');
      try {
        const bytes = await reportStorage.read(path(uid, id, photo));
        const result =
          thumbnail === true ? await sharp(bytes).resize(120, 120).jpeg().toBuffer() : bytes;
        res.json({ jpeg: result.toString('base64') });
      } catch {
        throw new Rejected(502, 'photo_unavailable');
      }
    },
  );
}

// The administrator route calls this only after verifying the operator and loading the report.
export async function readReportEvidence(id, data, index, storage = store) {
  const key = data.photoIds?.[index];
  if (
    typeof data.residentId !== 'string' ||
    !data.residentId ||
    !Array.isArray(data.photoIds) ||
    typeof key !== 'string' ||
    !/^[0-9a-f-]{36}$/.test(key)
  )
    return null;
  return storage.read(path(data.residentId, id, key));
}
