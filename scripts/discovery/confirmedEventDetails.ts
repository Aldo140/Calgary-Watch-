import type { DiscoveryEntity, EntityImage } from '../../src/types/discovery';

type EventDetails = { organizer?: string; source?: { name: string; url: string }; descriptionNote?: string; image?: EntityImage };

/** Approved editorial details for existing feed listings. Tickets and the canonical listing IDs stay with the feed. */
const details: Readonly<Record<string, EventDetails>> = {
  'calgary-roughnecks-vs-halifax-thunderbirds-bd79c5': {
    organizer: 'Calgary Roughnecks',
    source: { name: 'Calgary Roughnecks theme nights', url: 'https://calgaryroughnecks.com/theme-nights/' },
    descriptionNote: 'The Roughnecks have confirmed this game as their East Coast Kitchen Party theme night.',
  },
  'pwhl-takeover-tour-ottawa-charge-at-hamilton-havoc-d8a921': {
    organizer: 'Professional Women’s Hockey League',
    source: { name: 'PWHL Takeover Tour: Calgary', url: 'https://www.thepwhl.com/en/takeover-tour/calgary' },
    descriptionNote: 'The league will post the schedule for additional Calgary events on its Takeover Tour page closer to game day.',
  },
  'sophia-stel-the-greatest-tour-of-all-time-e83b32': {
    image: {
      src: '/images/events/sophia-stel-approved-2027.webp',
      alt: 'Sophia Stel posing indoors with her arms raised',
      credit: 'Courtesy of Sophia Stel / The Feldman Agency',
    },
  },
  'men-without-hats-910acd': {
    image: {
      src: '/images/events/men-without-hats-approved-2027.webp',
      alt: 'Men Without Hats band members posing together',
      credit: 'Courtesy of Men Without Hats / Shocore Music Inc.',
    },
  },
};

export function applyConfirmedEventDetails(entities: readonly DiscoveryEntity[]): DiscoveryEntity[] {
  return entities.map(entity => {
    if (entity.kind !== 'event' || entity.status !== 'published' || entity.sourceId !== 'ticketmaster-calgary') return entity;
    const update = details[entity.slug];
    if (!update) return entity;
    const { organizer, source, descriptionNote, image } = update;
    return {
      ...entity,
      ...(organizer ? { organizer } : {}),
      ...(source ? { sources: [{ ...source, kind: 'official' as const }, ...entity.sources.filter(existing => existing.url !== source.url)] } : {}),
      ...(descriptionNote && !entity.description.includes(descriptionNote) ? { description: entity.description.trim() + '\n\n' + descriptionNote } : {}),
      ...(image ? { image } : {}),
    };
  });
}
