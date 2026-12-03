import assert from 'node:assert/strict';
import {test} from 'node:test';
import {badgeFor,buildInbox,emptySeen,entryAt,landingView,markSeen,parseSeen,reconcileSeen,unreadOf,unreadTotal} from '../src/lib/adminInbox';
const entries=buildInbox({pendingClaims:2,ownerUpdates:3,marketRequests:1,newWebinarSignups:4,socialCorrections:2,socialReview:7,readerReplies:2});
test('every notification names the tab that holds it',()=>{
 const byId=Object.fromEntries(entries.map(e=>[e.id,e]));
 assert.equal(byId['owner-updates'].view,'updates');assert.equal(byId['webinar-signups'].view,'webinar');
 assert.equal(byId['social-corrections'].queue,'corrections');assert.equal(byId['reader-replies'].view,'replies');
 assert.ok(!entries.some(e=>e.count===0));
});
test('section and tab badges agree',()=>{
 const seen=emptySeen();
 assert.equal(badgeFor(entries,seen,'partners')!.count,10);
 assert.equal(badgeFor(entries,seen,'partners','updates')!.count,3);
 assert.equal(badgeFor(entries,seen,'partners','directory'),undefined);
 assert.equal(badgeFor(entries,seen,'ops','queue')!.count,9);
 assert.equal(badgeFor(entries,seen,'ops')!.tone,'critical');
});
test('opening a section lands on unread work, not the default tab',()=>{
 let seen=markSeen(emptySeen(),entries.filter(e=>e.id==='claims'),1);
 assert.deepEqual(landingView(entries,seen,'partners'),{view:'markets',queue:undefined});
 assert.deepEqual(landingView(entries,emptySeen(),'members'),{});
});
test('a queue item is new again only when the count grows',()=>{
 const claims=entries.find(e=>e.id==='claims')!;
 let seen=markSeen(emptySeen(),[claims],1);assert.equal(unreadOf(claims,seen),0);
 assert.equal(unreadOf({...claims,count:3},seen),1);
 seen=reconcileSeen(seen,[{...claims,count:1}]);assert.equal(seen.counts.claims,1);
 assert.equal(unreadOf({...claims,count:2},seen),1);
});
test('location matching uses default tabs and queues',()=>{
 const review=entries.find(e=>e.id==='social-review')!,corr=entries.find(e=>e.id==='social-corrections')!;
 assert.ok(entryAt(review,'ops',null,null));assert.ok(!entryAt(corr,'ops',null,null));assert.ok(entryAt(corr,'ops','queue','corrections'));
 assert.ok(entryAt(entries.find(e=>e.id==='claims')!,'partners',null,null));
});
test('stored state survives bad input and totals add up',()=>{
 assert.deepEqual(parseSeen('nope'),emptySeen());assert.deepEqual(parseSeen('{"counts":{"a":1,"b":"x"}}').counts,{a:1});
 assert.equal(unreadTotal(entries,emptySeen()),21);
});
