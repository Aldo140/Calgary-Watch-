/** Discovery documents are separate from incidents. Dates use ISO 8601 with an offset. */
export type EntityKind = 'event' | 'market' | 'business' | 'guide' | 'neighbourhood';
export interface EntitySource { name: string; url: string; retrievedAt?: string; kind: 'official' | 'editorial' | 'submission' | 'fixture' }
export interface EntityImage { src: string; alt: string; credit?: string; presentation?: 'poster' }
export interface EntityBase {
  id: string; kind: EntityKind; slug: string; title: string; summary: string; description: string;
  categories: string[]; tags: string[]; sources: EntitySource[]; image?: EntityImage;
  status: 'pending' | 'draft' | 'published' | 'archived'; verification: 'unverified' | 'source-checked' | 'source-feed' | 'organization-confirmed';
  verifiedAt?: string; fetchedAt?: string; sourceId?: string; sourceRecordId?: string;
  updatedAt: string; developmentOnly?: boolean; neighbourhood?: string;
  /** Set by the build only when an admin approved a listing claim for it (src/lib/verified.ts). Not the source check above. */
  ownerVerifiedAt?: string;
  /** A listing we set up for an owner and they have not claimed: shown only as a white-pages row in search (Nov 25), no profile page, until an approved claim stamps ownerVerifiedAt. */
  awaitingClaim?: boolean;
  /** Server-applied content version, used only to acknowledge successful publication. */
  ownerContentAppliedAt?: number;
  scores?: { featured?: number; editorial?: number; demand?: number; popularity?: number };
}
export interface Location { address: string; coordinates?: { lat: number; lng: number }; venue?: string;
  /** The owner's own map link, used for Directions when the address alone finds the wrong place (e.g. several host gyms). */
  directionsUrl?: string }
export interface Event extends EntityBase, Location {
  kind: 'event'; start: string; end: string; timezone: 'America/Edmonton';
  endTimeEstimated?: boolean; schedulePrecision?: 'date'; ticketSaleStatus?: 'not-on-sale' | 'on-sale' | 'unknown';
  pricing: 'free' | 'paid' | 'unknown'; priceRange?: [number, number]; tickets?: string;
  organizer: string; organizerEntityId?: string; cancelled?: boolean;
}
export interface Market extends EntityBase, Location {
  kind: 'market'; organizerEntityId?: string; amenities: string[]; parking?: string; transit?: string;
  petFriendly?: boolean; familyFriendly?: boolean; organizer: string; vendorIds: string[]; images: EntityImage[];
}
export interface MarketOccurrence { id: string; marketId: string; start: string; end: string; timezone: 'America/Edmonton'; cancelled: boolean; source: EntitySource }
/** A promo a local community partner offers CalgaryWatch readers. Shown only on searches about its topics and on the partner's own profile, never as an ad. */
export interface CommunityOffer { title: string; detail: string; topics: string[]; until: string; url?: string; urlLabel?: string }
export interface Business extends EntityBase, Location {
  kind: 'business'; name: string; phone?: string; email?: string; website?: string; hours?: Record<string, string>;
  priceLevel?: 1 | 2 | 3 | 4; images: EntityImage[]; socials: Record<string, string>; services: string[];
  claimed: boolean; partner: boolean; editorialSelection: boolean; offer?: string; sponsorshipDisclosure?: string;
  /** Featured Partner niche: searches it owns ("optometrist", "eye exam"), shown first for them. */
  featuredNiches?: string[];
  /** When the Featured placement ends (ISO). After it, the listing is an ordinary one again. */
  featuredUntil?: string;
  /** "paid" or "trial": for the admin report, never shown to readers. */
  featuredPlan?: 'paid' | 'trial';
  /** Community partner promos, matched to what the reader searched for (src/lib/communityOffers.ts). */
  communityOffers?: CommunityOffer[];
}
export interface GuideEntry { entityId: string; note: string; comparison?: Record<string, string> }
/** One stop on a guide's route. `entityId` links a listing we already carry (a market, a local place). */
export interface GuideStop { name: string; area: string; note: string; tip?: string; mapQuery: string; entityId?: string; detour?: boolean; /** The business's own booking or request link, shown under the tip. */ action?: { label: string; url: string } }
/** The at-a-glance strip on a guide: how long, how far, what it costs, when to go. */
export interface GuideFacts { time: string; distance: string; cost: string; season: string }
/** A guide's typographic cover: a two-colour wash, ink colour and one of the drawn motifs. */
export interface GuideCover { from: string; to: string; ink: string; motif: 'river' | 'market' | 'brick' | 'free' | 'skyline' | 'sunrise'; label: string }
export interface Guide extends EntityBase {
  kind: 'guide'; introduction: string; methodology: string; entries: GuideEntry[]; relatedGuideIds: string[]; sponsorshipDisclosure?: string;
  /** Editorial route. Older guides without stops fall back to introduction + methodology. */
  sections?: {title:string;body:string}[]; format?: 'route' | 'planning';
  stops?: GuideStop[]; facts?: GuideFacts; tips?: string[]; cover?: GuideCover;
  /** True when the stops form a walkable route in order, so a single "walk it" link makes sense. */
  route?: boolean;
}
export interface Neighbourhood extends EntityBase { kind: 'neighbourhood'; quadrant: string; entityIds: string[] }
export interface VendorAppearance { vendorId: string; marketOccurrenceId: string; source: EntitySource }
export interface ClaimRequest { id: string; entityId: string; requesterUid: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string }
export interface SubmissionBase { title: string; summary: string; description: string; address: string; venue?: string; organizer: string; sourceUrl: string; categories: string[]; tags: string[]; neighbourhood?: string; image?: EntityImage; coordinates?: { lat: number; lng: number } }
export interface EventSubmissionInput extends SubmissionBase { kind: 'event'; start: string; end: string; endTimeEstimated?: boolean; schedulePrecision?: 'date'; ticketSaleStatus?: 'not-on-sale' | 'on-sale' | 'unknown'; pricing: 'free' | 'paid' | 'unknown'; priceRange?: [number, number]; tickets?: string }
export interface MarketSubmissionInput extends SubmissionBase { kind: 'market'; occurrences: { sourceRecordId: string; start: string; end: string; cancelled: boolean }[]; amenities: string[]; parking?: string; transit?: string; petFriendly?: boolean; familyFriendly?: boolean }
export interface BusinessSubmissionInput extends SubmissionBase { kind: 'business'; website?: string }
export type InventorySubmissionInput = EventSubmissionInput | MarketSubmissionInput;
export interface EntitySubmission { id: string; submittedBy: string; input: InventorySubmissionInput; status: 'pending' | 'approved' | 'rejected'; createdAt: string }
export interface DemandTopic { id: string; normalizedQuery: string; resultsCount: number; timestamp: number }
export interface PartnerLead { id: string; entityId: string; status: 'new' | 'contacted' | 'interested' | 'partner' | 'closed'; notes?: string }
export type DiscoveryEntity = Event | Market | Business | Guide | Neighbourhood;
