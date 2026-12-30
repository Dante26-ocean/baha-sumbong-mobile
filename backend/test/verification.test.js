import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { createApi } from '../api.js';

const photo = await sharp({ create: { width: 48, height: 24, channels: 3, background: 'white' } })
  .withMetadata().png().toBuffer();

async function serve(t, db, storage, uid) {
  const app = createApi({
    db, storage,
    verify: async token => {
      if (token === 'bad') throw new Error();
      return { uid, email_verified: true, firebase: { sign_in_provider: token } };
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return async (body = photo, token = 'google.com') => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/v1/verification', {
      method: 'POST', body, headers: {
        'content-type': 'application/octet-stream', authorization: 'Bearer ' + token,
      },
    });
    return response.status;
  };
}

test('only verified Google residents can submit a valid photo', async t => {
  const db = {
    collection: () => ({ doc: () => ({}) }),
    getAll: async () => [{data: () => ({uid:'sample',role:'resident',verificationStatus:'not_submitted'})},
      {data: () => undefined}],
  };
  const send = await serve(t, db, {}, 'sample');
  assert.equal(await send(photo, 'bad'), 401);
  assert.equal(await send(photo, 'password'), 403);
  assert.equal(await send(Buffer.from('invalid image')), 422);
  assert.equal(await send(Buffer.alloc(8 * 1024 * 1024 + 1)), 413);
});

test('submission, rejection, private image replacement and race handling', {
  skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? ''),
}, async t => {
  const app = initializeApp({ projectId: 'demo-bahasumbong' });
  t.after(() => deleteApp(app));
  const db = getFirestore(app);
  const uid = randomUUID();
  const user = db.collection('users').doc(uid);
  const request = db.collection('verificationRequests').doc(uid);
  const files = new Map();
  let offline = true;
  const send = await serve(t, db, {
    async upload(owner, id, bytes) {
      if (offline) throw new Error('mock unavailable');
      assert.equal(owner, uid);
      const info = await sharp(bytes).metadata();
      assert.equal(info.format, 'jpeg');
      assert.equal(info.exif, undefined);
      files.set(id, bytes);
    },
    async remove(owner, id) { assert.equal(owner, uid); files.delete(id); },
  }, uid);
  assert.equal(await send(), 403);
  await user.set({uid, role:'resident', verificationStatus:'not_submitted'});
  assert.equal(await send(), 502);
  assert.equal((await request.get()).exists, false);
  assert.equal((await user.get()).data().verificationStatus, 'not_submitted');
  offline = false;
  assert.deepEqual((await Promise.all([send(),send()])).sort(), [201,409]);
  const first = (await request.get()).data();
  assert.equal(first.status,'pending');
  assert.equal(first.residentId,uid);
  assert.ok(first.submittedAt);
  assert.equal((await user.get()).data().verificationStatus,'pending');
  assert.deepEqual([...files.keys()],[first.certificateId]);
  assert.equal(await send(),409);
  await db.batch().update(user,{verificationStatus:'rejected'}).update(request,{status:'rejected'}).commit();
  assert.equal(await send(),201);
  const next = (await request.get()).data();
  assert.notEqual(first.certificateId,next.certificateId);
  assert.deepEqual([...files.keys()],[next.certificateId]);
  await db.batch().update(user,{verificationStatus:'approved'}).update(request,{status:'approved'}).commit();
  assert.equal(await send(),409);
});
