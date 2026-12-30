import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { createApi } from '../api.js';

test(
  'approved residents can submit once and read only their own protected photos',
  { skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8181' },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-bahasumbong' }, 'reports');
    const db = getFirestore(app);
    const uid = randomUUID(),
      other = randomUUID();
    const id = db.collection('reports').doc().id;
    const user = db.doc('users/' + uid);
    const files = new Map();
    let revoke = false;
    const server = createApi({
      db,
      verify: async (token) => ({
        uid: token,
        email_verified: true,
        firebase: { sign_in_provider: 'google.com' },
      }),
      reportStorage: {
        async upload(key, bytes) {
          files.set(key, bytes);
          if (revoke) await user.update({ verificationStatus: 'pending' });
        },
        async read(key) {
          return files.get(key);
        },
        async remove(key) {
          files.delete(key);
        },
      },
    }).listen(0, '127.0.0.1');
    t.after(async () => {
      server.close();
      await deleteApp(app);
    });
    await once(server, 'listening');
    const post = (body, who = uid, suffix = '') =>
      fetch('http://127.0.0.1:' + server.address().port + '/v1/reports' + suffix, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + who, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    const image = (
      await sharp({ create: { width: 20, height: 20, channels: 3, background: '#abc' } })
        .png()
        .toBuffer()
    ).toString('base64');
    const data = {
      id,
      latitude: 8.54,
      longitude: 124.75,
      description: 'Water covering half the road',
      locationDescription: 'Test street',
      problemType: 'Flooding',
      photos: [image],
      residentId: other,
      status: 'resolved',
    };
    assert.equal((await post(data)).status, 403);
    for (const key of [uid, other])
      await db
        .doc('users/' + key)
        .set({ uid: key, role: 'resident', verificationStatus: 'approved' });
    assert.equal((await post({ ...data, latitude: 91 })).status, 400);
    assert.equal((await post({ ...data, photos: Array(4).fill(image) })).status, 400);
    assert.equal((await post({ ...data, photos: [image, 'YWJj'] })).status, 422);
    assert.equal(files.size, 0);
    const results = await Promise.all([post(data), post(data)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 201]);
    assert.equal(files.size, 1);
    const stored = (await db.doc('reports/' + id).get()).data();
    assert.equal(stored.status, 'pending');
    assert.equal(stored.residentId, uid);
    assert.ok(stored.createdAt.toMillis());
    const get = (who) => post({ id, index: 0, thumbnail: true }, who, '/photo');
    assert.equal((await get(other)).status, 404);
    assert.ok((await (await get(uid)).json()).jpeg);
    revoke = true;
    assert.equal((await post({ ...data, id: db.collection('reports').doc().id })).status, 403);
    assert.equal(files.size, 1);
    assert.equal((await get(uid)).status, 403);
  },
);
