import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { looksLikeGibberish, wordCount } from '../src/lib/reportQuality';
import { readHomeArea } from '../src/lib/homeArea';

// Every resident report title and description in the archive as of Dec 2, 2026
// that admins kept on the map. None of these may ever be blocked.
const REAL = [
  'Car Prowler, Stolen goods',
  'Police Presence',
  'Stolen bike',
  'Varsity (Vandoos) Sketchy guy prowling around - pretending to be on phone taking pictures',
  'Garage broken into',
  'Varsity/Vandoos - Guy breaking into cars',
  'stolen bike :(',
  'Front Porch & Backyard Robberies, Thieves',
  'Stolen Vehicle - White Dodge Journey 2016 License Plate : (CVZ- 5638)',
  'Stolen Bike',
  'STOLEN HONDA ACCORD',
  'Robbery',
  'Nighttime Screamer',
  'Car break in downtown',
  'car crash',
  'Water main break on 17 Ave SW near the LRT, crews on scene',
  'Power out in Mission since 7pm, ENMAX truck here',
  'Strong smell of gas by the Shoppers on Macleod Trail',
  'Black ice on Crowchild southbound',
  'Mississippi Street', // repeated letters, still a word
  'Rue Saint-Jérôme, près du parc',
  'YYC CPS LRT',
];

// The Dec 1 troll reports plus the old test junk admins hid by hand.
const MASH = [
  'Bzbnxnsnznsjdjddjjd',
  'Jxjjsjjsjs',
  'Jjfjjxj',
  'Nxbxnxnxnbxxbxbzbshshshhs',
  'lalalalalalalalla',
  'tetstsetestset',
  'rfsefsefsefsefefsefsef',
  'jabwhd akjbdwa kjw bdbakw',
  'Bsjjsjdjjdjjjjj',
  'asdfghjkl',
  'hgfhgf qwerty jkjkjk',
];

describe('report quality guard', () => {
  for (const text of REAL) {
    it(`lets through: ${text}`, () => assert.equal(looksLikeGibberish(text), false));
  }
  for (const text of MASH) {
    it(`blocks: ${text}`, () => assert.equal(looksLikeGibberish(text), true));
  }
  it('counts words', () => {
    assert.equal(wordCount('Car Prowler, Stolen goods'), 4);
    assert.equal(wordCount('Bzbnxnsnznsjdjddjjd'), 1);
    assert.equal(wordCount('Plate CVZ-5638'), 3);
  });
  it('drops a mashed home area instead of greeting the reader with it', () => {
    assert.equal(readHomeArea('Bsjjsjdjjdjjjjj'), null);
    assert.deepEqual(readHomeArea('copperfield'), { kind: 'community', name: 'Copperfield', quadrant: 'SE' });
  });
});
