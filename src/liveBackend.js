import { collection, doc, query, where, orderBy, limit, onSnapshot, runTransaction,
  writeBatch, serverTimestamp, updateDoc, deleteDoc } from 'firebase/firestore';

// Public web SDK configuration, not an administrative credential.
export const productionFirebaseConfig = {
  apiKey: 'AIzaSyAiawH4K9GaHGjOJ4qbjQkJrtRWe_dqCpY',
  authDomain: 'tea-confessions.firebaseapp.com',
  projectId: 'tea-confessions',
  appId: '1:751037797594:web:7ccefa8c5b75c0d18b81e3'
};
export const POST_COLLECTION = 'teaLivePostsV1';
export const postRef = (db, id) => doc(db, POST_COLLECTION, id);
export const commentRef = (db, postId, id) => doc(db, POST_COLLECTION, postId, 'comments', id);
export const liveQuery = db => query(collection(db, POST_COLLECTION),
  where('expiresAt', '>', Date.now() + 90000), orderBy('expiresAt', 'desc'), limit(50));
export const commentsQuery = (db, postId) => query(collection(db, POST_COLLECTION, postId, 'comments'),
  orderBy('createdAt', 'desc'), limit(80));
export function hydrateReactions(data) {
  const reactions = {};
  for (const reaction of Object.values(data.userReactions || {})) {
    if (typeof reaction === 'string') reactions[reaction] = (reactions[reaction] || 0) + 1;
  }
  return { ...data, reactions };
}
export function normalizeComments(raw) {
  const ids = new Set(raw.map(c => c.id));
  return raw.map(c => hydrateReactions({...c, parentId: ids.has(c.parentId) ? c.parentId : null}));
}
// A fresh, server-time-stamped per-UID write gate must be updated atomically with
// each new post/comment/report; security rules enforce the cooldown.
async function createWithGate(db, uid, ref, data, key) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'teaLiveRateLimitsV1', uid), { key, at: serverTimestamp() });
  batch.set(ref, data);
  await batch.commit();
}
export async function publishPost(db, uid, post) {
  const { id, comments, reactions, ...data } = post;
  await createWithGate(db, uid, postRef(db, id), data, 'p:' + id);
}
export async function publishComment(db, uid, postId, comment) {
  const { id, reactions, ...data } = comment;
  await createWithGate(db, uid, commentRef(db, postId, id), data, 'c:' + postId + ':' + id);
}
export async function reportContent(db, uid, target, reason) {
  const ref = doc(collection(db, 'teaLiveReportsV1'));
  const data = { reporterId: uid, postId: target.postId, commentId: target.commentId || null,
    reason, at: serverTimestamp() };
  await createWithGate(db, uid, ref, data, 'r:' + ref.id);
}
export async function toggleLiveReaction(db, ref, uid, reaction) {
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw Error('This note is unavailable.');
    const reactions = { ...snap.data().userReactions };
    if (reactions[uid] === reaction) delete reactions[uid];
    else reactions[uid] = reaction;
    tx.update(ref, { userReactions: reactions });
  });
}
export async function voteLive(db, postId, uid, index) {
  await runTransaction(db, async tx => {
    const ref = postRef(db, postId), snap = await tx.get(ref);
    if (!snap.exists()) throw Error('This poll is unavailable.');
    const poll = snap.data().poll;
    if (!poll || poll.votes[uid] !== undefined || !Number.isInteger(index) || index < 0 || index >= poll.options.length) throw Error('Invalid or already submitted vote.');
    tx.update(ref, { poll: { ...poll, votes: { ...poll.votes, [uid]: index } } });
  });
}
