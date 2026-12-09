/**
 * Approve one pending listing claim from GitHub Actions, for when nobody is
 * signed in to /admin. Same transaction as the admin button
 * (approveOrganizationClaim), run as a trusted system actor.
 *
 *   npx tsx scripts/claims/approve-claim.ts <entityId> <claimant email> [--apply]
 *
 * Reports only by default. The claimant email must match the claim's account
 * or work email, so a wrong entity id can never approve a stranger.
 */
import { opsDb } from '../ops/lib/firebase';
import { approveOrganizationClaim } from './approve-organization';

const [entityId, email] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const apply = process.argv.includes('--apply');
if (!entityId || !email) throw new Error('Usage: approve-claim.ts <entityId> <claimant email> [--apply]');

async function main() {
  const db = opsDb();
  const want = email.trim().toLowerCase();
  const snap = await db.collection('listing_claims').where('entityId', '==', entityId).get();
  const rows = snap.docs.map(d => d.data()).filter(c => [c.accountEmail, c.workEmail].some(e => String(e ?? '').trim().toLowerCase() === want));
  if (!rows.length) throw new Error(`No claim on ${entityId} from ${want} (${snap.size} claims on this listing).`);
  for (const c of rows) {
    console.log(`${c.entityTitle} · ${c.name} (${c.role}) · status ${c.status} · ${new Date(c.createdAt).toISOString()}`);
    if (c.status !== 'pending') continue;
    if (!apply) { console.log('Would approve (run with --apply).'); continue; }
    await approveOrganizationClaim(db, 'system:approve-claim', { uid: c.uid, entityId: c.entityId }, {}, Date.now(), { system: true });
    console.log('Approved.');
  }
}
main().catch(error => { console.error(error); process.exit(1); });
