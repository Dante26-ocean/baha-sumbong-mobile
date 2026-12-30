import { FieldValue } from 'firebase-admin/firestore';

// The inbox write and the originating action share one transaction.
// No image, certificate identifier, contact information or credentials are copied.
function deliver(tx, account, inbox, kind, target) {
  tx.create(account.collection(inbox).doc(), {
    kind,
    target,
    read: false,
    createdAt: FieldValue.serverTimestamp(),
  });
}
export function notifyResident(tx, db, uid, kind, target) {
  if (typeof uid !== 'string' || !uid || uid.includes('/')) throw Error('Invalid resident');
  deliver(tx, db.collection('users').doc(uid), 'residentNotices', kind, target);
}
export async function notifyAdmins(tx, db, kind, target) {
  const admins = await tx.get(db.collection('users').where('role', '==', 'admin'));
  for (const account of admins.docs) {
    if (account.data().uid === account.id) deliver(tx, account.ref, 'adminNotices', kind, target);
  }
}
