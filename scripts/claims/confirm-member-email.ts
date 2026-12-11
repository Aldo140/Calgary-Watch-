/**
 * Marks one account's email as verified when we already know the person owns
 * the mailbox (e.g. they wrote to us from it) but our verification email never
 * reached them. Report-only unless --apply. Logs no addresses or ids: the
 * repository is public.
 */
import { getAuth } from 'firebase-admin/auth';
import { inventoryDatabase } from '../discovery/firebase';
const email = (process.argv[2] || '').trim().toLowerCase();
const apply = process.argv.includes('--apply');
if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.error('Requires FIREBASE_SERVICE_ACCOUNT in a secure runtime.'); process.exit(1); }
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error('Pass one email address.'); process.exit(1); }
inventoryDatabase();
try {
  const user = await getAuth().getUserByEmail(email);
  const before = { exists: true, emailVerified: user.emailVerified, disabled: user.disabled, providers: user.providerData.map(p => p.providerId) };
  if (user.emailVerified) console.log(JSON.stringify({ ...before, result: 'already verified, nothing to do' }));
  else if (!apply) console.log(JSON.stringify({ ...before, result: 'report only; rerun with apply to mark verified' }));
  else { await getAuth().updateUser(user.uid, { emailVerified: true }); console.log(JSON.stringify({ ...before, result: 'marked verified' })); }
} catch (e) {
  if ((e as { code?: string }).code === 'auth/user-not-found') console.log(JSON.stringify({ exists: false, result: 'no account with that email yet' }));
  else throw e;
}
