import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { v2 as cloudinary } from 'cloudinary';
import { createApi } from './api.js';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Missing server configuration: ' + name);
  return value;
}

const projectId = 'bahasumbong-mobile';
const key = JSON.parse(readFileSync(required('GOOGLE_APPLICATION_CREDENTIALS'), 'utf8'));
if (key.project_id !== projectId || key.type !== 'service_account') {
  throw new Error('Expected credentials for the mobile project.');
}
if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('Use npm test for isolated tests.');
}
initializeApp({ credential: cert(key), projectId });
cloudinary.config({
  cloud_name: required('CLOUDINARY_CLOUD_NAME'),
  api_key: required('CLOUDINARY_API_KEY'),
  api_secret: required('CLOUDINARY_API_SECRET'),
  secure: true,
});

function publicId(uid, id) {
  return 'bahasumbong-mobile/certificates/' + Buffer.from(uid).toString('base64url') + '/' + id;
}

const storage = {
  upload(uid, id, bytes) {
    const path = publicId(uid, id);
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        resource_type: 'image', type: 'authenticated', public_id: path,
        overwrite: false, timeout: 45000,
      }, (error, image) => {
        if (error || !image || image.existing || image.type !== 'authenticated' ||
            image.public_id !== path || image.format !== 'jpg') {
          reject(new Error('Certificate upload failed.'));
        } else resolve();
      });
      stream.on('error', reject);
      stream.end(bytes);
    });
  },
  async remove(uid, id) {
    const result = await cloudinary.uploader.destroy(publicId(uid, id), {
      resource_type: 'image', type: 'authenticated', invalidate: true, timeout: 10000,
    });
    if (!['ok', 'not found'].includes(result.result)) throw new Error('Cleanup failed');
  },
};

const api = createApi({
  db: getFirestore(),
  verify: token => getAuth().verifyIdToken(token, true),
  storage,
});
const server = api.listen(Number(process.env.PORT || 3000), '0.0.0.0');
server.requestTimeout = 90000;
