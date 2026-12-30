import { randomUUID } from 'node:crypto';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import sharp from 'sharp';
import { store } from './reports.js';

const uuid = (id) => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id);
const path = (uid, id) =>
  'bahasumbong-mobile/profiles/' + Buffer.from(uid).toString('base64url') + '/' + id;

export function mountProfile(
  app,
  { db, Rejected, authenticate, capacity, prepareImage, profileStorage = store },
) {
  function approved(p, uid) {
    if (p?.uid !== uid || p.role !== 'resident' || p.verificationStatus !== 'approved')
      throw new Rejected(403, 'approval_required');
  }
  const throttle = (limit) =>
    rateLimit({
      windowMs: 600000,
      limit,
      keyGenerator: (_req, res) => res.locals.uid,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'try_later' },
    });
  async function cleanup(uid, id) {
    if (!uuid(id)) return;
    try {
      await profileStorage.remove(path(uid, id));
    } catch {
      console.warn('Profile photo cleanup needed', id);
    }
  }
  app.post('/v1/profile/photo', authenticate, throttle(100), capacity, async (_req, res) => {
    const { uid } = res.locals;
    const data = (await db.collection('users').doc(uid).get()).data();
    approved(data, uid);
    if (!uuid(data.profilePhotoId)) throw new Rejected(404, 'no_photo');
    try {
      const bytes = await profileStorage.read(path(uid, data.profilePhotoId));
      res.json({ jpeg: bytes.toString('base64') });
    } catch {
      throw new Rejected(502, 'photo_unavailable');
    }
  });
  app.post(
    '/v1/profile/update',
    authenticate,
    throttle(15),
    capacity,
    express.json({ limit: '4200kb', inflate: false }),
    async (req, res) => {
      const { uid } = res.locals;
      const body = req.body ?? {};
      const { displayName, phoneNumber, location, expectedName, revision, photo } = body;
      const fields = [
        'displayName',
        'phoneNumber',
        'location',
        'expectedName',
        'revision',
        'photo',
      ];
      const line = (v, max) =>
        typeof v === 'string' && v.length <= max && !/[\x00-\x1f\x7f]/.test(v);
      if (
        Object.keys(body).some((key) => !fields.includes(key)) ||
        !line(displayName, 100) ||
        !displayName.trim() ||
        !line(location, 100) ||
        typeof phoneNumber !== 'string' ||
        (phoneNumber !== '' && !/^\+?[0-9]{7,15}$/.test(phoneNumber)) ||
        typeof expectedName !== 'string' ||
        (revision !== '' && !uuid(revision))
      )
        throw new Rejected(400, 'invalid_profile');
      const ref = db.collection('users').doc(uid);
      function check(p) {
        approved(p, uid);
        if ((p.profileRevision ?? '') !== revision || p.displayName !== expectedName)
          throw new Rejected(409, 'stale_profile');
      }
      const original = (await ref.get()).data();
      check(original);
      const next = randomUUID();
      const changes = {
        displayName: displayName.trim(),
        phoneNumber,
        location: location.trim(),
        profileRevision: next,
      };
      if (photo !== undefined) {
        if (
          typeof photo !== 'string' ||
          !photo ||
          photo.length > 4194304 ||
          photo.length % 4 ||
          /[^a-zA-Z0-9+/=]/.test(photo)
        )
          throw new Rejected(422, 'invalid_photo');
        const buffer = Buffer.from(photo, 'base64');
        if (buffer.toString('base64') !== photo) throw new Rejected(422, 'invalid_photo');
        const image = await prepareImage(buffer);
        const jpeg = await sharp(image)
          .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
          .jpeg({ quality: 86 })
          .toBuffer();
        changes.profilePhotoId = randomUUID();
        try {
          await profileStorage.upload(path(uid, changes.profilePhotoId), jpeg);
        } catch {
          await cleanup(uid, changes.profilePhotoId);
          throw new Rejected(502, 'upload_failed');
        }
      }
      try {
        await db.runTransaction(async (tx) => {
          check((await tx.get(ref)).data());
          tx.update(ref, changes);
        });
      } catch (err) {
        if (err instanceof Rejected) {
          await cleanup(uid, changes.profilePhotoId);
          throw err;
        }
        // The server may have committed despite a timeout. Keep the new asset if uncertain.
        const latest = await ref.get().catch(() => null);
        if (latest?.data()?.profileRevision !== next) {
          if (changes.profilePhotoId)
            console.warn('Check unconfirmed profile photo', changes.profilePhotoId);
          throw new Rejected(503, 'check_profile');
        }
      }
      if (changes.profilePhotoId) await cleanup(uid, original.profilePhotoId);
      res.json({ revision: next });
    },
  );
}
