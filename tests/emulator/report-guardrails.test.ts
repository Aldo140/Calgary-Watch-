/** Run with Firebase emulators:exec (firestore); never connects to a production project. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator, doc, getFirestore, serverTimestamp, setDoc, terminate, Timestamp, updateDoc, writeBatch, type Firestore,
} from 'firebase/firestore';

const fsHost = process.env.FIRESTORE_EMULATOR_HOST;
if (!fsHost || !/^127\.0\.0\.1:|^localhost:/.test(fsHost)) throw Error('Run inside the local Firestore emulator; remote projects are forbidden.');
const projectId = 'demo-calgary-photos';
const apps: FirebaseApp[] = [];
let seq = 0;

function client(uid: string | null, claims: Record<string, unknown> = {}) {
  const app = initializeApp({ projectId, apiKey: 'emulator-only' }, `guard-${++seq}`);
  apps.push(app);
  const token = uid ? { mockUserToken: { sub: uid, user_id: uid, email: `${uid}@example.org`, email_verified: true, ...claims } } : {};
  const db = getFirestore(app);
  const [h, p] = fsHost!.split(':');
  connectFirestoreEmulator(db, h, Number(p), token);
  return db;
}
after(async () => { await Promise.all(apps.map(async (app) => { await terminate(getFirestore(app)); await deleteApp(app); })); });

function incident(uid: string, extra: Record<string, unknown> = {}) {
  return {
    title: 'Bike stolen from parkade', description: 'Lock cut overnight, blue Norco.', category: 'crime', neighborhood: 'Beltline',
    lat: 51.04, lng: -114.07, timestamp: Date.now(), name: 'Dana', source_name: 'Dana', anonymous: false,
    verified_status: 'unverified', report_count: 1, authorUid: uid, visibility: 'public', flag_count: 0, flagged_by: [], ...extra,
  };
}

function post(db: Firestore, uid: string, extra: Record<string, unknown> = {}, quota: Record<string, unknown> | null = { windowStart: serverTimestamp(), count: 1, lastAt: serverTimestamp() }) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'incidents', crypto.randomUUID()), incident(uid, extra));
  if (quota) batch.set(doc(db, 'report_quota', uid), quota);
  return batch.commit();
}

test('the Dec 1 keyboard-mash reports are refused', async () => {
  const troll = [
    ['Bzbnxnsnznsjdjddjjd', 'Nxbxnxnxnbxxbxbzbshshshhs'],
    ['Jxjjsjjsjs', 'Hdhjsjjznxhjsjjs'],
    ['Jjfjjxj', 'Hzjjjzjjzkjjbvvz'],
  ];
  for (const [i, [title, description]] of troll.entries()) {
    await assert.rejects(post(client(`troll${i}`), `troll${i}`, { title, description }), /permission/i, title);
  }
  // A real headline cannot carry a single-token description either.
  await assert.rejects(post(client('t9'), 't9', { description: 'Stolen    ' }), /permission/i);
  await assert.rejects(post(client('t8'), 't8', { description: 'qwrtzpsdfg cvbnm' }), /permission/i);
});

test('ordinary and non-English reports still post', async () => {
  await post(client('ok1'), 'ok1');
  await post(client('ok2'), 'ok2', { title: 'Fire: smoke near LRT', description: 'Smoke near the LRT' });
  await post(client('ok3'), 'ok3', { title: 'ਚੋਰੀ ਹੋਈ ਕਾਰ', description: 'ਸਾਡੀ ਕਾਰ ਰਾਤ ਨੂੰ ਚੋਰੀ ਹੋ ਗਈ' });
  await post(client('ok4'), 'ok4', { title: 'CPS on scene NE', description: 'lots of cops on\n36 st ne rn' });
});

test('a report without its posting-limit stamp is refused', async () => {
  await assert.rejects(post(client('nq'), 'nq', {}, null), /permission/i);
  // A stamp with a client-chosen time does not count.
  await assert.rejects(post(client('nq2'), 'nq2', {}, { windowStart: Timestamp.now(), count: 1, lastAt: Timestamp.now() }), /permission/i);
});

test('one report a minute: a second one right away is refused', async () => {
  const db = client('fast');
  await post(db, 'fast');
  // The quota doc now exists; the next state must count up, and the gap rule refuses it.
  const batch = writeBatch(db);
  batch.set(doc(db, 'incidents', crypto.randomUUID()), incident('fast'));
  batch.update(doc(db, 'report_quota', 'fast'), { count: 2, lastAt: serverTimestamp() });
  await assert.rejects(batch.commit(), /permission/i);
  // Resetting the window to dodge the limit is refused too.
  await assert.rejects(post(db, 'fast'), /permission/i);
});

test('a reporter cannot rewrite their own quota by hand', async () => {
  const db = client('cheat');
  await post(db, 'cheat');
  await assert.rejects(updateDoc(doc(db, 'report_quota', 'cheat'), { count: 0 }), /permission/i);
  await assert.rejects(setDoc(doc(client('other'), 'report_quota', 'cheat'), { windowStart: serverTimestamp(), count: 1, lastAt: serverTimestamp() }), /permission/i);
});

test('blocked accounts cannot post, and only admins can block', async () => {
  await assert.rejects(setDoc(doc(client('blocky'), 'blocked_reporters', 'blocky'), { uid: 'blocky', reason: 'x', blockedAt: 1, blockedBy: 'blocky' }), /permission/i);
  const admin = client('boss', { email: 'aldo@calgarywatch.ca' });
  await setDoc(doc(admin, 'blocked_reporters', 'blocky'), { uid: 'blocky', reason: 'keyboard mash', blockedAt: Date.now(), blockedBy: 'boss' });
  await assert.rejects(post(client('blocky'), 'blocky'), /permission/i);
});
