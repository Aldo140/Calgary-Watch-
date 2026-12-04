import assert from 'node:assert/strict';
import { it } from 'node:test';
import { applyConfirmedEventDetails } from '../scripts/discovery/confirmedEventDetails.ts';
import type { Event } from '../src/types/discovery.ts';

const fakeEvent = (slug: string) => ({
  id: 'canonical-id', kind: 'event', status: 'published', sourceId: 'ticketmaster-calgary',
  slug, description: 'Feed description.', organizer: 'Placeholder',
  tickets: 'https://www.ticketmaster.ca/event/test',
  sources: [{ name: 'Ticketmaster', url: 'https://www.ticketmaster.ca/event/test', kind: 'editorial' }],
} as Event);

it('puts each confirmed organizer link first without changing tickets, IDs or inventory count', () => {
  const fixtures = [
    [fakeEvent('calgary-roughnecks-vs-halifax-thunderbirds-bd79c5'), 'https://calgaryroughnecks.com/theme-nights/'],
    [fakeEvent('pwhl-takeover-tour-ottawa-charge-at-hamilton-havoc-d8a921'), 'https://www.thepwhl.com/en/takeover-tour/calgary'],
  ] as const;
  for (const [event, url] of fixtures) {
    const [updated, ...others] = applyConfirmedEventDetails([event]) as Event[];
    assert.equal(others.length, 0);
    assert.equal(updated.id, event.id);
    assert.equal(updated.tickets, event.tickets);
    assert.equal(updated.sources[0].url, url);
    assert.equal(updated.sources[0].kind, 'official');
    assert.deepEqual(updated.sources.slice(1), event.sources);
    assert.deepEqual(applyConfirmedEventDetails([updated]), [updated]);
  }
});

it('uses the preferred Men Without Hats tour artwork without unnecessary credit and leaves unrelated or unpublished records alone', () => {
  const artist = fakeEvent('men-without-hats-910acd');
  const unrelated = fakeEvent('another-show');
  const archived: Event = { ...artist, status: 'archived' };
  const [updated, other, inactive] = applyConfirmedEventDetails([artist, unrelated, archived]) as Event[];
  assert.match(updated.image?.src ?? '', /men-without-hats-tour-2027\.webp$/);
  assert.equal(updated.image?.credit, undefined);
  assert.equal(updated.image?.presentation, 'poster');
  assert.equal(updated.tickets, artist.tickets);
  assert.equal(other, unrelated);
  assert.equal(inactive, archived);
});

it('adds only the approved credited Sophia Stel press photo to her canonical listing', () => {
  const event = fakeEvent('sophia-stel-the-greatest-tour-of-all-time-e83b32');
  const [updated] = applyConfirmedEventDetails([event]) as Event[];
  assert.deepEqual(updated, {
    ...event,
    image: {
      src: '/images/events/sophia-stel-approved-2027.webp',
      alt: 'Sophia Stel posing indoors with her arms raised',
      credit: 'Courtesy of Sophia Stel / The Feldman Agency',
    },
  });
});

it('applies approved concert photos with their exact credits and original ticket details', () => {
  const cases = [
    ['quartetto-di-cremona-552a5c', 'calgary-pro-musica', 'quartetto-di-cremona-press-2027.webp', 'Genoa Olga Dimenshtein'],
    ['air-supply-a-matter-of-time-canada-tour-a0d464', 'ticketmaster-calgary', 'air-supply-press-2027.webp', 'Denise Truscello'],
    ['the-legendary-life-of-tom-petty-4ef97d', 'ticketmaster-calgary', 'clayton-bellamy-tom-petty-press-2027.webp', 'Travis Nesbitt'],
    ['yamato-tamayura-61f94c', 'werklund-partner-season-2026-27', 'yamato-tamayura-press-2027.webp', 'Courtesy of YAMATO Drummers of Japan'],
    ['troupe-vertigo-cirque-alice-with-the-calgary-phil-d4d3d2', 'ticketmaster-calgary', 'cirque-alice-trailer-2027.webp', 'Courtesy of Troupe Vertigo'],
  ] as const;
  for (const [slug, sourceId, filename, credit] of cases) {
    const fixture: Event = { ...fakeEvent(slug), sourceId };
    const [updated] = applyConfirmedEventDetails([fixture]) as Event[];
    assert.equal(updated.image?.src, '/images/events/' + filename);
    assert.equal(updated.image?.credit, credit);
    assert.deepEqual({ ...updated, image: undefined }, { ...fixture, image: undefined });
    const wrongFeed = { ...fixture, sourceId: 'other-feed' };
    assert.equal(applyConfirmedEventDetails([wrongFeed])[0], wrongFeed);
  }
});

it('adds Michelle Sound’s, Sanaz Mazinani’s and Shaheer Zazai’s artist pages after the Contemporary Calgary source without changing the organizer link', () => {
  const event: Event = { ...fakeEvent('tectonic-shifts-83b5fc'), sourceId: 'contemporary-calgary', sources: [{ name: 'Contemporary Calgary', url: 'https://www.contemporarycalgary.com/whats-on/tectonic-shifts', kind: 'official' }] };
  const [updated] = applyConfirmedEventDetails([event]) as Event[];
  assert.deepEqual(updated.sources[0], event.sources[0]);
  assert.equal(updated.sources.length, 4);
  assert.equal(updated.sources[1].url, 'https://ceremonialart.ca/michelle-sound-cree-metis/');
  assert.equal(updated.sources[1].kind, 'editorial');
  assert.equal(updated.sources[2].url, 'https://www.sanazmazinani.com/thresholdii');
  assert.equal(updated.sources[3].url, 'https://www.patelbrown.com/shaheerzazai');
  assert.deepEqual(applyConfirmedEventDetails([updated]), [updated]);
});

it('adds the Green Fools Jack and the Beanstalk art to both Calgary Pro Musica family concerts', () => {
  for (const slug of ['jack-and-the-beanstalk-calgary-pro-musica-family-concert-1-pm-e32109', 'jack-and-the-beanstalk-calgary-pro-musica-family-concert-3-30-pm-6e66a7']) {
    const event: Event = { ...fakeEvent(slug), sourceId: 'calgary-pro-musica' };
    const [updated] = applyConfirmedEventDetails([event]) as Event[];
    assert.equal(updated.image?.src, '/images/events/jack-and-the-beanstalk-green-fools-2027.webp');
    assert.equal(updated.image?.credit, 'Courtesy of Green Fools Theatre');
  }
});

it('adds the approved Clarion and Ira Glass press photos', () => {
  const clarion: Event = { ...fakeEvent('clarion-c028b8'), sourceId: 'ticketmaster-calgary' };
  const ira: Event = { ...fakeEvent('stories-for-a-saturday-night-10f04b'), sourceId: 'werklund-partner-season-2026-27' };
  const [c, i] = applyConfirmedEventDetails([clarion, ira]) as Event[];
  assert.equal(c.image?.credit, 'Marcus Felix');
  assert.equal(i.image?.src, '/images/events/ira-glass-press-2027.webp');
  assert.match(i.description, /funny stories with feelings/);
});
