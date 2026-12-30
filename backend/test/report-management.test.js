import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createApi } from '../api.js';

test(
  'Report management enforces administrator permissions, evidence ownership and ordered changes',
  { skip: process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8181' },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-bahasumbong' }, 'report-admin');
    const db = getFirestore(app);
    const admin = randomUUID(),
      residentId = randomUUID(),
      photo = randomUUID();
    const report = db.collection('reports').doc();
    const id = report.id;
    const operator = db.doc('users/' + admin);
    const fields = {
      residentId,
      photoIds: [photo],
      description: 'Water on the bridge',
      status: 'pending',
    };
    await operator.set({ uid: admin, role: 'admin' });
    await db.doc('users/' + residentId).set({ uid: residentId, role: 'resident' });
    await report.set(fields);
    const reads = [];
    const server = createApi({
      db,
      verify: async (token) => ({
        uid: token === 'resident' ? residentId : admin,
        firebase: { sign_in_provider: token === 'google' ? 'google.com' : 'password' },
      }),
      reportStorage: {
        async read(key) {
          reads.push(key);
          return Buffer.from([255, 216, 255]);
        },
      },
    }).listen(0, '127.0.0.1');
    t.after(async () => {
      server.close();
      await deleteApp(app);
    });
    await once(server, 'listening');
    function post(route, body, token = 'admin') {
      return fetch('http://127.0.0.1:' + server.address().port + '/v1/admin/reports/' + route, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: JSON.stringify({ id, ...body }),
      });
    }
    const first = { expected: 'pending', status: 'in_progress' };
    for (const token of ['', 'google', 'resident']) {
      assert.equal((await post('photo', { index: 0 }, token)).status, token ? 403 : 401);
      assert.equal((await post('status', first, token)).status, token ? 403 : 401);
    }
    assert.equal((await post('photo', { index: 1 })).status, 404);
    assert.equal((await post('photo', { index: -1 })).status, 400);
    assert.equal(reads.length, 0);
    const res = await post('photo', { index: 0, residentId: 'other', photoIds: ['other'] });
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal((await res.json()).jpeg, '/9j/');
    assert.deepEqual(reads, [
      'bahasumbong-mobile/reports/' +
        Buffer.from(residentId).toString('base64url') +
        '/' +
        id +
        '/' +
        photo,
    ]);
    for (const status of ['resolved', 'rejected'])
      assert.equal((await post('status', { expected: 'pending', status })).status, 400);
    const both = await Promise.all([post('status', first), post('status', first)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    assert.equal(
      (await post('status', { expected: 'in_progress', status: 'resolved', description: 'x' }))
        .status,
      200,
    );
    assert.deepEqual((await report.get()).data(), { ...fields, status: 'resolved' });
    assert.equal((await post('status', { expected: 'resolved', status: 'pending' })).status, 400);
    await operator.update({ role: 'resident' });
    assert.equal((await post('photo', { index: 0 })).status, 403);
  },
);
