/** Read-only audit of everything people submit through /markets, /apply and Market HQ.
 * Plaintext must only be piped into encryption, never logged. */
import {inventoryDatabase} from '../discovery/firebase';
const db=inventoryDatabase();
const all=async(name:string)=>(await db.collection(name).limit(500).get()).docs.map(d=>({id:d.id,...d.data()}));
const [applications,service,messages,vendors,lineups,contacts]=await Promise.all([
 all('vendor_applications'),all('market_service_requests'),all('vendor_messages'),all('market_vendors'),all('market_lineups'),all('market_vendor_contacts'),
]);
const claims=(await db.collection('listing_claims').limit(500).get()).docs.map(d=>({id:d.id,...d.data()} as Record<string,unknown>))
 .filter(c=>/market|hsca|crossroads|farmers|makers|bazaar|fair/i.test(`${c.entityId} ${c.entityTitle} ${c.entityPath}`))
 .map(c=>({id:c.id,entityId:c.entityId,entityTitle:c.entityTitle,status:c.status,createdAt:c.createdAt,reviewedAt:c.reviewedAt,approvedOrganizationId:c.approvedOrganizationId}));
const count=(rows:Record<string,unknown>[])=>rows.reduce<Record<string,number>>((m,r)=>{const k=String(r.marketId??'');m[k]=(m[k]??0)+1;return m;},{});
process.stdout.write(JSON.stringify({at:new Date().toISOString(),applications,service,messages:messages.map(m=>({...m,body:undefined,bodyChars:String((m as Record<string,unknown>).body??'').length})),vendorsByMarket:count(vendors),lineups:lineups.map(l=>({id:l.id,marketId:(l as Record<string,unknown>).marketId,published:(l as Record<string,unknown>).published,start:(l as Record<string,unknown>).start})),contactsByMarket:count(contacts),marketClaims:claims}));
