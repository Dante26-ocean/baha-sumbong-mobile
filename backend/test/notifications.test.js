import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { createApi } from '../api.js';

test(
  'inboxes follow verification, resubmission, approval and report transitions exactly once',
  { skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8181' },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-bahasumbong' }, 'notifications');
    const db = getFirestore(app);
    const [admin, other, uid] = [randomUUID(), randomUUID(), randomUUID()];
    const id = db.collection('reports').doc().id;
    const account = (key) => db.doc('users/' + key);
    for (const key of [admin, other]) await account(key).set({ role: 'admin', uid: key });
    await account(uid).set({ role: 'resident', uid, verificationStatus: 'not_submitted' });
    const files = { async upload() {}, async remove() {} };
    const api = createApi({
      db,
      verify: async (key) => ({
        uid: key,
        email_verified: true,
        firebase: { sign_in_provider: key === uid ? 'google.com' : 'password' },
      }),
      storage: files,
      reportStorage: files,
    }).listen(0, '127.0.0.1');
    t.after(async () => {
      api.close();
      await deleteApp(app);
    });
    await once(api, 'listening');
    const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#eee' } })
      .jpeg()
      .toBuffer();
    async function post(path, body, key = admin) {
      const r = await fetch('http://127.0.0.1:' + api.address().port + '/v1/' + path, {
        method: 'POST',
        headers: {
          'Content-Type': Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json',
          Authorization: 'Bearer ' + key,
        },
        body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
      });
      await r.text();
      return r.status;
    }
    for (const action of ['reject', 'approve']) {
      assert.equal(await post('verification', image, uid), 201);
      const submission = (await db.doc('verificationRequests/' + uid).get()).data();
      const decision = {
        residentId: uid,
        certificateId: submission.certificateId,
        status: 'pending',
        archived: false,
      };
      assert.equal(await post('admin/verification/' + action, decision), 200);
      assert.equal(await post('admin/verification/' + action, decision), 409);
    }
    const data = {
      id,
      problemType: 'Flooding',
      latitude: 8.54,
      longitude: 124.75,
      locationDescription: 'Demo road',
      description: 'A sample report',
      photos: [image.toString('base64')],
    };
    assert.equal(await post('reports', data, uid), 201);
    assert.equal(await post('reports', data, uid), 200);
    for (const [expected, status] of [
      ['pending', 'in_progress'],
      ['in_progress', 'resolved'],
    ]) {
      const change = { id, expected, status };
      assert.equal(await post('admin/reports/status', change), 200);
      assert.equal(await post('admin/reports/status', change), 409);
    }
    for (const key of [admin, other, uid]) {
      const resident = key === uid;
      const docs = (
        await account(key)
          .collection(resident ? 'residentNotices' : 'adminNotices')
          .get()
      ).docs.filter((d) => resident || [id, uid].includes(d.data().target));
      assert.deepEqual(
        docs.map((d) => d.data().kind).sort(),
        resident
          ? ['approved', 'in_progress', 'resolved']
          : ['report', 'resubmission', 'verification'],
      );
      for (const doc of docs) {
        const row = doc.data();
        assert.deepEqual(Object.keys(row).sort(), ['createdAt', 'kind', 'read', 'target']);
        assert.equal(row.read, false);
        assert.ok(row.createdAt.toMillis());
      }
      if (key === admin) await docs[0].ref.update({ read: true });
    }
  },
);
