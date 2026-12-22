/**
 * The CalgaryWatch Network: a free network of Calgary businesses that we
 * introduce to each other (opt-in, both sides say yes first), to community
 * partners and to residents. /network writes one request per form to
 * NETWORK_REQUESTS; scripts/network/requests.ts emails each new one to admins.
 *
 * Kept honest: the page never claims a member count, perks or intros that
 * don't exist yet. Add real member perks to NETWORK_PERKS only once the
 * member has said yes to listing it.
 */

export const NETWORK_REQUESTS = 'network_requests';
export const NETWORK_CONSENT = 'network-v1';
export const NETWORK_PATH = '/network';

export type NetworkMode = 'join' | 'intro';

export const NETWORK_KINDS = [
  'Restaurant, cafe or bar',
  'Shop or maker',
  'Health, wellness or clinic',
  'Beauty, salon or spa',
  'Fitness or sport',
  'Home services or trades',
  'Professional services',
  'Events, arts or entertainment',
  'Community association or non-profit',
  'Other',
] as const;

/** Real perks members offer each other. Empty until members list one. */
export const NETWORK_PERKS: { business: string; perk: string; url: string }[] = [];

export type NetworkRequest = {
  mode: NetworkMode;
  name: string;
  business: string;
  email: string;
  website: string;
  kind: string;
  neighbourhood: string;
  offer: string;
  need: string;
  perk: string;
  givesBack: boolean;
  consent: typeof NETWORK_CONSENT;
  via: string;
  createdAt: number;
  status: 'new';
};

const clean = (s: string, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function normalizeWebsite(raw: string): string {
  const s = clean(raw, 200);
  if (!s) return '';
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (!/\.[a-z]{2,}$/i.test(u.hostname)) return '';
    return u.href.replace(/\/$/, '').slice(0, 200);
  } catch { return ''; }
}

export const isEmail = (s: string) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(s);

/** The document the page writes. Mirrors the firestore.rules check for network_requests. */
export function buildNetworkRequest(input: {
  mode: NetworkMode; name: string; business: string; email: string; website: string; kind: string;
  neighbourhood: string; offer: string; need: string; perk: string; givesBack: boolean; via: string;
}, now = Date.now()): NetworkRequest {
  return {
    mode: input.mode === 'intro' ? 'intro' : 'join',
    name: clean(input.name, 80),
    business: clean(input.business, 120),
    email: clean(input.email, 254).toLowerCase(),
    website: normalizeWebsite(input.website),
    kind: (NETWORK_KINDS as readonly string[]).includes(input.kind) ? input.kind : 'Other',
    neighbourhood: clean(input.neighbourhood, 60),
    offer: clean(input.offer, 400),
    need: clean(input.need, 400),
    perk: clean(input.perk, 200),
    givesBack: Boolean(input.givesBack),
    consent: NETWORK_CONSENT,
    via: clean(input.via, 60).replace(/[^a-z0-9_.-]/gi, ''),
    createdAt: now,
    status: 'new',
  };
}

/** The form's validation, kept here so tests cover it. */
export function networkProblem(r: Pick<NetworkRequest, 'mode' | 'name' | 'business' | 'email' | 'need'>): string {
  if (r.name.length < 2) return 'Add your name.';
  if (r.business.length < 2) return 'Add your business name.';
  if (!isEmail(r.email)) return 'That email does not look right.';
  if (r.mode === 'intro' && r.need.length < 8) return 'Tell us who you would like to meet, in a sentence.';
  return '';
}
