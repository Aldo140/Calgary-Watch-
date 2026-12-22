/**
 * /give: where Calgarians can help this winter. Every line comes from the
 * charity's own page (see `source`), checked on CHECKED_ON. Re-check before
 * changing anything; never guess hours or needs. Network members who host a
 * drop-off go in GIVE_HOSTS once the charity has agreed to it.
 */
export const GIVE_CHECKED_ON = '2026-12-22';

export type GiveDropOff = { name: string; address: string; hours?: string };
export type GiveOrg = {
  slug: string;
  name: string;
  what: string;
  needs: string[];
  rules?: string;
  dropOffs: GiveDropOff[];
  dropOffNote?: string;
  donateUrl: string;
  volunteerUrl?: string;
  source: { label: string; url: string }[];
  note?: { text: string; until: string };
};

export const GIVE_ORGS: GiveOrg[] = [
  {
    slug: 'calgary-food-bank',
    name: 'Calgary Food Bank',
    what: 'Emergency food hampers for Calgarians, through the warehouse and partner agencies.',
    needs: ['Baby cereal, infant formula and diapers (sizes 4, 5 and 6 most needed)', 'Shampoo, conditioner, hand soap and deodorant', 'Unopened pet food', 'Birthday party kits'],
    rules: 'No open or broken packages, homemade or home-canned food, dented or unlabelled cans, alcohol, supplements or medication.',
    dropOffs: [{ name: 'Calgary Food Bank warehouse, Door 7', address: '5000 11 Street SE, Calgary', hours: 'Mon to Thu 8 am to 7:30 pm, Fri and Sat 8 am to 3 pm' }],
    dropOffNote: 'Grocery store bins take non-perishable food only.',
    donateUrl: 'https://www.calgaryfoodbank.com/donate/',
    volunteerUrl: 'https://www.calgaryfoodbank.com/volunteer/',
    source: [{ label: 'Wish list', url: 'https://www.calgaryfoodbank.com/wishlist/' }, { label: 'Contact and hours', url: 'https://www.calgaryfoodbank.com/contact/' }],
    note: { text: 'Holiday hours: check the contact page before you go. It lists closures on Dec 24, 25 and 28.', until: '2026-12-29' },
  },
  {
    slug: 'the-mustard-seed',
    name: 'The Mustard Seed',
    what: 'Meals, shelter, housing and clothing for Calgarians experiencing poverty and homelessness.',
    needs: ['Winter boots, jackets, gloves and mitts', 'Blankets and towels', 'New, unopened underwear (small to large)', 'Men’s clothing in size medium', 'Toothbrushes, travel toothpaste, deodorant, razors, lip balm', 'Pads, children’s diapers (sizes 4 to 6) and adult diapers'],
    rules: 'Clothing new or gently used and laundered. No hygiene items that contain alcohol.',
    dropOffs: [
      { name: 'Community Impact Centre', address: '102 11 Ave SE, Calgary', hours: 'Every day 8 am to 6 pm' },
      { name: 'Starfield Building', address: '5495 61 Ave SE, Calgary', hours: 'Every day 8 am to 7 pm' },
    ],
    dropOffNote: 'Its Spirit of Giving drive also takes items at four churches across the city; the list is on its page.',
    donateUrl: 'https://theseed.ca/urgently-needed?form=donate',
    volunteerUrl: 'https://theseed.ca/volunteer',
    source: [{ label: 'Urgently needed (Calgary)', url: 'https://theseed.ca/urgently-needed' }, { label: 'Spirit of Giving 2026', url: 'https://theseed.ca/spirit' }],
  },
  {
    slug: 'inn-from-the-cold',
    name: 'Inn from the Cold',
    what: 'Emergency shelter and housing support for Calgary families with children.',
    needs: ['Snow pants for adults and babies, baby winter jackets', 'Baby clothes (newborn to 2), pajamas for the whole family', 'Diapers and training pants (all sizes), baby wipes, Enfamil A+ formula', 'Full-size shampoo, body wash, toothpaste, deodorant', 'Laundry soap, dish soap and cleaning supplies'],
    rules: 'Items must be new, unworn and unopened, and on their list. No hand-knit items.',
    dropOffs: [],
    dropOffNote: 'Drop-offs are arranged ahead: email donate@innfromthecold.org or call 403-263-8384 ext. 3.',
    donateUrl: 'https://innfromthecold.org/donate/',
    volunteerUrl: 'https://innfromthecold.org/volunteer/',
    source: [{ label: 'Critical needs list', url: 'https://innfromthecold.org/support-families-this-spring-needs-list/' }, { label: 'Holiday giving', url: 'https://innfromthecold.org/holiday-giving/' }],
    note: { text: 'Gifts made before December 31 are matched, per its holiday giving page.', until: '2026-12-31' },
  },
  {
    slug: 'calgary-drop-in-centre',
    name: 'Calgary Drop-In Centre',
    what: 'Shelter, meals, health care and housing help for adults experiencing homelessness.',
    needs: ['Money goes furthest: the Centre buys essentials like toques, socks and hand warmers in bulk'],
    dropOffs: [],
    dropOffNote: 'For item donations, start from the Centre’s site; it runs a separate free goods program.',
    donateUrl: 'https://calgarydropin.ca/donate',
    volunteerUrl: 'https://calgarydropin.ca/volunteer/',
    source: [{ label: 'Calgary Drop-In Centre', url: 'https://calgarydropin.ca/' }],
  },
];

/** CalgaryWatch Network members hosting a drop-off, only once the charity has agreed. */
export const GIVE_HOSTS: { business: string; org: string; address: string; until: string; url: string }[] = [];
