import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createApi } from '../api.js';
import { readCertificate } from '../admin.js';
import { v2 as cloudinary } from 'cloudinary';

test('signed authenticated URL is used server-side only', async (t) => {
  cloudinary.config({ cloud_name: 'demo', api_key: '123', api_secret: 'test' });
  const id = randomUUID();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname;
    assert.ok(path.startsWith('/demo/image/authenticated/s--'));
    assert.ok(path.endsWith('/bahasumbong-mobile/certificates/dXNlcg/' + id + '.jpg'));
    assert.equal(options.redirect, 'error');
    return new Response(Buffer.from([255, 216, 255]), {
      headers: { 'Content-Type': 'image/jpeg' },
    });
  });
  assert.equal((await readCertificate('user', id)).length, 3);
});

test(
  'review, archive, restore, concurrent decisions and resubmission',
  {
    skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8181',
  },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-bahasumbong' }, 'review-tests');
    const db = getFirestore(app);
    const aid = randomUUID();
    const residentId = randomUUID();
    const admin = db.doc('users/' + aid);
    const user = db.doc('users/' + residentId);
    const request = db.doc('verificationRequests/' + residentId);
    const data = { residentId, certificateId: randomUUID(), status: 'pending', archived: false };
    async function submit() {
      await user.set({ uid: residentId, role: 'resident', verificationStatus: 'pending' });
      await request.set({ ...data });
    }
    await submit();
    await admin.set({ uid: aid, role: 'admin' });
    let calls = 0;
    const server = createApi({
      db,
      verify: async (token) => {
        if (token === 'bad') throw new Error();
        return {
          uid: token === 'resident' ? residentId : aid,
          firebase: { sign_in_provider: token === 'google' ? 'google.com' : 'password' },
        };
      },
      loadCertificate: async (uid, id) => {
        assert.equal(uid, residentId);
        assert.equal(id, data.certificateId);
        calls++;
        return Buffer.from('sample');
      },
    }).listen(0, '127.0.0.1');
    t.after(async () => {
      server.close();
      await deleteApp(app);
    });
    await once(server, 'listening');
    async function send(action, token = 'admin', values = {}) {
      const r = await fetch(
        'http://127.0.0.1:' + server.address().port + '/v1/admin/verification/' + action,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ ...data, ...values }),
        },
      );
      assert.equal(r.headers.get('cache-control'), 'no-store');
      if (r.ok && action === 'preview') assert.deepEqual(await r.json(), { jpeg: 'c2FtcGxl' });
      return r.status;
    }
    assert.equal(await send('preview', 'bad'), 401);
    assert.equal(await send('preview', 'google'), 403);
    assert.equal(await send('preview', 'resident'), 403);
    assert.equal(await send('approve', 'resident'), 403);
    assert.equal(await send('preview', 'admin', { residentId: '../path' }), 400);
    assert.equal(await send('preview', 'admin', { certificateId: randomUUID() }), 409);
    assert.equal(calls, 0);
    assert.equal(await send('preview'), 200);
    assert.equal(calls, 1);
    assert.equal(await send('archive'), 200);
    assert.equal(await send('approve', 'admin', { archived: true }), 409);
    assert.equal(await send('restore', 'admin', { archived: true }), 200);
    assert.equal(await send('reject'), 200);
    assert.equal((await user.get()).data().verificationStatus, 'rejected');
    const old = data.certificateId;
    data.certificateId = randomUUID();
    await submit();
    assert.equal(await send('approve', 'admin', { certificateId: old }), 409);
    assert.deepEqual((await Promise.all([send('approve'), send('approve')])).sort(), [200, 409]);
    assert.equal((await request.get()).data().status, 'approved');
    assert.equal((await user.get()).data().verificationStatus, 'approved');
    await admin.update({ role: 'resident' });
    assert.equal(await send('preview'), 403);
  },
);
