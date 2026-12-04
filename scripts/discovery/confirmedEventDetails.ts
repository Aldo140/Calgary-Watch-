import type { DiscoveryEntity, EntityImage } from '../../src/types/discovery';

type EventDetails = { sourceId?: string; organizer?: string; source?: { name: string; url: string }; relatedLinks?: Array<{ name: string; url: string }>; descriptionNote?: string; image?: EntityImage };

const JACK_IMAGE: EntityImage = {
  src: '/images/events/jack-and-the-beanstalk-green-fools-2027.webp',
  alt: 'Illustration of a red-haired boy climbing a giant beanstalk surrounded by violins and music notes',
  credit: 'Courtesy of Green Fools Theatre',
};

/** Approved editorial details for existing feed listings. Tickets and the canonical listing IDs stay with the feed. */
const details: Readonly<Record<string, EventDetails>> = {
  'quartetto-di-cremona-552a5c': {
    sourceId: 'calgary-pro-musica',
    image: {
      src: '/images/events/quartetto-di-cremona-press-2027.webp',
      alt: 'Quartetto di Cremona standing with their instruments onstage',
      credit: 'Genoa Olga Dimenshtein',
    },
  },
  'air-supply-a-matter-of-time-canada-tour-a0d464': {
    image: {
      src: '/images/events/air-supply-press-2027.webp',
      alt: 'Air Supply’s Graham Russell and Russell Hitchcock standing on a road',
      credit: 'Denise Truscello',
    },
  },
  'the-legendary-life-of-tom-petty-4ef97d': {
    image: {
      src: '/images/events/clayton-bellamy-tom-petty-press-2027.webp',
      alt: 'Clayton Bellamy wearing a wide-brimmed hat in warm light',
      credit: 'Travis Nesbitt',
    },
  },
  'clarion-c028b8': {
    image: {
      src: '/images/events/clarion-live-press-2027.webp',
      alt: 'Clarion playing live under blue stage lights in front of a crowd',
      credit: 'Marcus Felix',
    },
  },
  'stories-for-a-saturday-night-10f04b': {
    sourceId: 'werklund-partner-season-2026-27',
    descriptionNote: 'This American Life host Ira Glass brings a night of storytelling in the style he pioneered on the radio show: funny stories with feelings, about people who may as well be your neighbours, your friends, or you. Longtime listeners and first-timers alike are welcome.',
    image: {
      src: '/images/events/ira-glass-press-2027.webp',
      alt: 'Ira Glass in red glasses holding a coffee cup in a wood-panelled diner booth',
      credit: 'McCausland, courtesy of The Steven Barclay Agency',
    },
  },
  'yamato-tamayura-61f94c': {
    sourceId: 'werklund-partner-season-2026-27',
    image: {
      src: '/images/events/yamato-tamayura-press-2027.webp',
      alt: 'YAMATO drummers shouting mid-performance behind large red taiko drums',
      credit: 'Courtesy of YAMATO Drummers of Japan',
    },
  },
  'troupe-vertigo-cirque-alice-with-the-calgary-phil-d4d3d2': {
    image: {
      src: '/images/events/cirque-alice-trailer-2027.webp',
      alt: 'A Cirque Alice acrobat in a playing-card costume balancing on hand canes against a red backdrop',
      credit: 'Courtesy of Troupe Vertigo',
    },
  },
  'jack-and-the-beanstalk-calgary-pro-musica-family-concert-1-pm-e32109': {
    sourceId: 'calgary-pro-musica',
    image: JACK_IMAGE,
  },
  'jack-and-the-beanstalk-calgary-pro-musica-family-concert-3-30-pm-6e66a7': {
    sourceId: 'calgary-pro-musica',
    image: JACK_IMAGE,
  },
  'tectonic-shifts-83b5fc': {
    sourceId: 'contemporary-calgary',
    relatedLinks: [
      { name: 'More of Michelle Sound’s work (Ceremonial Art)', url: 'https://ceremonialart.ca/michelle-sound-cree-metis/' },
      { name: 'Sanaz Mazinani: Threshold II', url: 'https://www.sanazmazinani.com/thresholdii' },
      { name: 'Shaheer Zazai at Patel Brown', url: 'https://www.patelbrown.com/shaheerzazai' },
    ],
  },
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
      src: '/images/events/men-without-hats-tour-2027.webp',
      alt: 'Men Without Hats tour artwork with the band performing amid brightly coloured lights',
      presentation: 'poster',
    },
  },
};

export function applyConfirmedEventDetails(entities: readonly DiscoveryEntity[]): DiscoveryEntity[] {
  return entities.map(entity => {
    if (entity.kind !== 'event' || entity.status !== 'published') return entity;
    const update = details[entity.slug];
    if (!update || entity.sourceId !== (update.sourceId ?? 'ticketmaster-calgary')) return entity;
    const { organizer, source, relatedLinks = [], descriptionNote, image } = update;
    const withSource = source ? [{ ...source, kind: 'official' as const }, ...entity.sources.filter(existing => existing.url !== source.url)] : entity.sources;
    const extra = relatedLinks.filter(link => !withSource.some(existing => existing.url === link.url)).map(link => ({ ...link, kind: 'editorial' as const }));
    const sources = extra.length ? [...withSource, ...extra] : withSource;
    return {
      ...entity,
      ...(organizer ? { organizer } : {}),
      ...(sources !== entity.sources ? { sources } : {}),
      ...(descriptionNote && !entity.description.includes(descriptionNote) ? { description: entity.description.trim() + '\n\n' + descriptionNote } : {}),
      ...(image ? { image } : {}),
    };
  });
}
