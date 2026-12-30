import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { createApi } from '../api.js';
test(
  'Profile ownership, validation, photo replacement and racing updates',
  { skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8181' },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-bahasumbong' }, 'profile');
    const db = getFirestore(app);
    const uid = randomUUID(),
      second = randomUUID(),
      user = db.doc('users/' + uid);
    const files = new Map();
    const server = createApi({
      db,
      verify: async (token) => ({
        uid: token,
        email_verified: true,
        firebase: { sign_in_provider: 'google.com' },
      }),
      profileStorage: {
        async upload(key, bytes) {
          files.set(key, bytes);
        },
        async remove(key) {
          files.delete(key);
        },
        async read(key) {
          return files.get(key);
        },
      },
    }).listen(0, '127.0.0.1');
    t.after(async () => {
      server.close();
      await deleteApp(app);
    });
    await once(server, 'listening');
    const post = (body, token = uid, route = 'update') =>
      fetch('http://127.0.0.1:' + server.address().port + '/v1/profile/' + route, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    const photo = (
      await sharp({ create: { width: 600, height: 600, channels: 3, background: '#abc' } })
        .png()
        .toBuffer()
    ).toString('base64');
    const input = {
      displayName: 'Sample User',
      expectedName: 'Test',
      phoneNumber: '',
      location: 'Tagoloan',
      revision: '',
      photo,
    };
    const data = {
      uid,
      role: 'resident',
      displayName: 'Test',
      email: 'demo@example.org',
      verificationStatus: 'pending',
    };
    await user.set(data);
    assert.equal((await post(input)).status, 403);
    await user.update({ verificationStatus: 'approved' });
    for (const fields of [
      { role: 'admin' },
      { email: 'x' },
      { uid: second },
      { displayName: ' ' },
      { phoneNumber: 'x' },
    ])
      assert.equal((await post({ ...input, ...fields })).status, 400);
    assert.equal((await post({ ...input, photo: 'YWJj' })).status, 422);
    const r = await post(input);
    assert.equal(r.status, 200);
    const { revision } = await r.json();
    const first = (await user.get()).data();
    assert.equal(first.email, data.email);
    assert.equal(first.role, 'resident');
    assert.equal(first.displayName, input.displayName);
    assert.equal(files.size, 1);
    const key = [...files.keys()][0];
    assert.equal((await sharp(files.get(key)).metadata()).width, 512);
    await db.doc('users/' + second).set({ ...data, uid: second, verificationStatus: 'approved' });
    assert.equal((await post({ uid }, second, 'photo')).status, 404);
    assert.ok((await (await post({}, uid, 'photo')).json()).jpeg.startsWith('/9j/'));
    const replacement = {
      ...input,
      expectedName: input.displayName,
      revision,
      phoneNumber: '+639000000000',
    };
    const both = await Promise.all([post(replacement), post(replacement)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    assert.equal(files.size, 1);
    assert.equal(files.has(key), false);
    const modified = (await user.get()).data();
    assert.equal(modified.phoneNumber, replacement.phoneNumber);
    assert.equal(
      (
        await post({
          ...replacement,
          revision: modified.profileRevision,
          photo: undefined,
          phoneNumber: '',
        })
      ).status,
      200,
    );
    assert.equal((await user.get()).data().profilePhotoId, modified.profilePhotoId);
  },
);
