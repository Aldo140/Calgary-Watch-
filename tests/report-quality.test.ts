import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { descriptionProblem, headlineProblem, isWordLike, looksLikeGibberish, reportTextProblem } from '../src/lib/reportQuality.js';

// The three reports posted on Dec 1 2026 that started this.
const TROLL = [
  ['Bzbnxnsnznsjdjddjjd', 'Nxbxnxnxnbxxbxbzbshshshhs'],
  ['Jxjjsjjsjs', 'Hdhjsjjznxhjsjjs'],
  ['Jjfjjxj', 'Hzjjjzjjzkjjbvvz'],
];

describe('report text quality', () => {
  it('refuses the keyboard-mash reports', () => {
    for (const [title, description] of TROLL) {
      assert.ok(headlineProblem(title), title);
      assert.ok(descriptionProblem(description), description);
      assert.ok(reportTextProblem(title, description));
    }
  });

  it('refuses other mash and single-token descriptions', () => {
    for (const text of ['asdfghjkl qwrtyp', 'hhhhhhh jjjjjjj', 'shshshshs bxbxbxbx', 'sdfgsdfg sdfgsdfg ok']) {
      assert.ok(descriptionProblem(text), text);
    }
    assert.ok(descriptionProblem('Stolen'));
  });

  it('lets real reports through, including short, messy and non-English ones', () => {
    const ok: Array<[string, string]> = [
      ['Car broken into', 'Window smashed on a grey Civic outside 1420 17 Ave SW around 2am.'],
      ['Bike stolen from parkade', 'Lock cut overnight, blue Norco.'],
      ['Fire: smoke near LRT', 'Smoke near the LRT'],
      ['CPS on scene NE', 'lots of cops on 36 st ne rn'],
      ['Medical: man down', 'man down, 911 called'],
      ['Suspicious vehicle', 'van parked here 3 days, plates BCX 4821'],
      ['Robo de bicicleta', 'Me robaron la bicicleta en el garaje anoche.'],
      ['ਚੋਰੀ ਹੋਈ ਕਾਰ', 'ਸਾਡੀ ਕਾਰ ਰਾਤ ਨੂੰ ਚੋਰੀ ਹੋ ਗਈ'],
      ['家门口包裹被偷', '中午 快递 下午 不见了'],
      ['Rhythm club noise', 'Loud music past 2am, strength of bass shakes windows'],
    ];
    for (const [title, description] of ok) {
      assert.equal(reportTextProblem(title, description), null, `${title} / ${description}`);
    }
  });

  it('judges single tokens sensibly', () => {
    for (const w of ['911', '17th', 'RCMP', 'NW', "neighbour's", 'Saddletowne']) assert.ok(isWordLike(w), w);
    for (const w of ['Jjfjjxj', 'bzbnxnsnz', 'qwrtypsdfg']) assert.ok(!isWordLike(w), w);
  });
});

describe('home area mash', () => {
  it('reads a mashed home area as no area, but every Calgary community as real', async () => {
    const { readHomeArea } = await import('../src/lib/homeArea.js');
    const { CALGARY_COMMUNITIES } = await import('../src/data/calgaryCommunities.js');
    assert.equal(readHomeArea('Bsjjsjdjjdjjjjj'), null);
    const names = (CALGARY_COMMUNITIES as Array<{ name: string }>).map((c) => c.name);
    assert.ok(names.length > 100);
    for (const name of names) assert.ok(!looksLikeGibberish(name), name);
    for (const area of ['Okotoks', 'near the Bow', 'Varsity, NW']) assert.notEqual(readHomeArea(area), null, area);
  });
});
