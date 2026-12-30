import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createApi } from '../api.js';

test(
  'rejections and support messages enforce ownership, single replies and notices',
  { skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8181' },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-bahasumbong' }, 'support-test');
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
    const post = async (key, path, data) =>
      (
        await fetch('http://127.0.0.1:' + api.address().port + '/v1/' + path, {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, ...data }),
        })
      ).status;
    const request = { message: 'Where is my profile?' };
    assert.equal(await post(uid, 'support', request), 403);
    await account(uid).update({ verificationStatus: 'approved' });
    assert.equal(await post(uid, 'support', { message: 'short' }), 400);
    assert.equal(await post(uid, 'support', request), 201);
    assert.equal(await post(uid, 'support', request), 201);
    const notices = async (key, box, kind) =>
      (
        await account(key)
          .collection(box + 'Notices')
          .get()
      ).docs.filter((d) => d.data().target === id && d.data().kind === kind);
    for (const key of [admin, other])
      assert.equal((await notices(key, 'admin', 'support_request')).length, 1);
    const reply = (key) => post(key, 'admin/support/reply', { message: 'Open the profile tab.' });
    assert.equal(await reply(uid), 403);
    assert.deepEqual((await Promise.all([reply(admin), reply(other)])).sort(), [200, 409]);
    assert.equal((await notices(uid, 'resident', 'support_reply')).length, 1);
    const report = db.doc('reports/' + id);
    await report.set({ residentId: uid, status: 'pending' });
    const reject = (reason, key = admin) =>
      post(key, 'admin/reports/status', {
        expected: 'pending',
        status: 'rejected',
        rejectionReason: reason,
      });
    for (const reason of [undefined, 44, '  ', '...', 'a'.repeat(501)])
      assert.equal(await reject(reason), 400);
    assert.equal(await reject('Duplicate', uid), 403);
    assert.equal(await reject('  Duplicate report '), 200);
    assert.equal(await reject('Different reason'), 409);
    assert.equal((await report.get()).data().rejectionReason, 'Duplicate report');
    assert.equal((await notices(uid, 'resident', 'rejected')).length, 1);
  },
);
