/**
 * /gift-guide: CalgaryWatch's Last-Minute Gift Guide, December 2026.
 *
 * One gift per local business, each one picked and priced by the business
 * itself (by email to aldo@calgarywatch.ca). Free to be in. A $49 Editor's
 * Pick moves a gift to the top with a bigger photo and is always labelled.
 *
 * Copy rules: facts and prices only from the business's own email or website,
 * never a made-up review or a visit nobody made. A pick without a price stays
 * hidden (`ready: false`) until the business confirms it.
 *
 * The guide publishes Saturday Dec 12 at 6 am Calgary time. Before that the
 * page shows a short "coming Saturday" note; ?preview=1 shows the full guide
 * so partners can check their spot.
 */

export const GIFT_GUIDE_PATH = '/gift-guide';
/** Calgary is UTC-6 year-round. */
export const GIFT_GUIDE_PUBLISH = '2026-12-12T06:00:00-06:00';
/** After Christmas Eve the guide says it's over and drops off the homepage. */
export const GIFT_GUIDE_ENDS = '2026-12-25T00:00:00-06:00';

export type GiftKind = 'Food & treats' | 'Drinks' | 'Experiences' | 'Style' | 'Toys & hobbies';

export interface GiftPick {
  id: string;
  shop: string;
  gift: string;
  /** As the business wrote it, e.g. "$39.99" or "From $40". */
  price?: string;
  kind: GiftKind;
  /** One or two lines, from the business's own words or site. */
  line: string;
  /** Where to buy or book. */
  url: string;
  where: string;
  image?: { src: string; alt: string };
  /** Extra options the business named. */
  also?: string[];
  /** Reader discount code, once the business sends it. */
  code?: { code: string; detail: string };
  /** Paid $49 Editor's Pick (or agreed trade). Shown first, labelled. */
  editorsPick?: boolean;
  /** False until the business has confirmed the gift and price. */
  ready: boolean;
  /** When they said yes (ISO date), for our records. */
  added: string;
}

export const GIFT_KINDS: GiftKind[] = ['Food & treats', 'Drinks', 'Experiences', 'Style', 'Toys & hobbies'];

export const GIFT_PICKS: GiftPick[] = [
  {
    id: 'righteous-gelato',
    shop: 'Righteous Gelato',
    gift: 'Tour & Tasting or Gelato Academy',
    price: 'From $40',
    kind: 'Experiences',
    line: 'Go behind the scenes at Righteous HQ and taste the lineup, or make your own custom flavour from scratch, built in pairs, at the Gelato Academy.',
    url: 'https://www.righteousgelato.com/collections/calgary-curbside',
    where: 'Righteous Gelato HQ, Calgary',
    image: { src: '/images/gift-guide/righteous-gelato.webp', alt: 'Making custom gelato at a Righteous Gelato Gelato Academy session' },
    code: { code: 'CW26', detail: '15% off for CalgaryWatch readers' },
    // Trade approved by Tulla Dec 9: Editor's Pick placement for the 15% reader
    // code + giveaway of two pints (corrected by Tulla Dec 10) + IG share.
    editorsPick: true,
    ready: true,
    added: '2026-12-07',
  },
  {
    id: 'comedy-cave',
    shop: 'The Comedy Cave',
    gift: 'Laugh Your Pass Off membership',
    price: '$45',
    kind: 'Experiences',
    line: 'One pass for the rest of 2026 and all of 2027 at Calgary’s comedy club: a new headliner every week, six nights a week. Digital gift cards in any amount too.',
    url: 'https://comedycave.com/laugh-pass/?utm_source=calgarywatch&utm_medium=referral&utm_campaign=gift-guide',
    where: 'The Comedy Cave, 1020 8 Avenue SW',
    image: { src: '/images/features/comedy-cave/local-showcase.webp', alt: 'Comedians on stage at The Comedy Cave Local Showcase' },
    also: ['Dinner & Show for two, $39.99', 'Digital gift cards, any amount'],
    // Paid CalgaryWatch Featured partner (holiday push, Dec 2026). Gift and
    // prices from comedycave.com, as in their approved /feature/comedy-cave.
    editorsPick: true,
    ready: true,
    added: '2026-12-09',
  },
  {
    id: 'goodbake',
    shop: 'Goodbake',
    gift: 'Assorted Party Pack (20 minis)',
    price: '$39.99',
    kind: 'Food & treats',
    line: 'Twenty individually packed Crunchy Brownie Minis in four flavours, made for gifting and sharing.',
    url: 'https://www.goodbake.co/products/assorted-crunchy-brownie-party-pack',
    where: 'Order online at goodbake.co',
    image: { src: '/images/gift-guide/goodbake.webp', alt: 'Goodbake Assorted Party Pack of crunchy brownie minis' },
    ready: true,
    added: '2026-12-09',
  },
  {
    id: 'crowfoot-wine-spirits',
    shop: 'Crowfoot Wine & Spirits',
    gift: 'Bridgeland Distillery Whisky Gift Pack (4 x 100 ml)',
    price: '$68.89 + GST & deposit',
    kind: 'Drinks',
    line: 'Four Calgary-made whiskies from Bridgeland Distillery in one gift box: Alberta Wheat, Innisfail, Single Blend and Taber Corn.',
    url: 'https://crowfootliquor.com',
    where: 'Crowfoot Signature store, 7414 Crowfoot Road NW',
    image: { src: '/images/gift-guide/crowfoot-bridgeland.webp', alt: 'Bridgeland Distillery whisky and cocktail gift box sets' },
    also: ['Bridgeland Cocktail Gift Pack (4 x 100 ml), $57.99 + GST & deposit', 'Barrel Board Smoker Kit, $106.49', 'Custom gift baskets, any amount'],
    ready: true,
    added: '2026-12-09',
  },
  {
    id: 'butts-and-co',
    shop: 'Butts & Co.',
    gift: 'Daneson Single Malt toothpicks',
    price: '$15 single · $58 variety pack',
    kind: 'Style',
    line: 'Toothpicks barrel-aged in Islay single malt for a smoky, peaty flavour with notes of caramel. A stocking stuffer, sold single, as a variety pack or a hostess gift.',
    url: 'https://calvinbuttsbespoke.com',
    where: 'In store only at Butts & Co., #105, 3470 18 Street SW (Marda Loop)',
    image: { src: '/images/gift-guide/butts-daneson.webp', alt: 'Daneson Single Malt toothpicks in glass tubes with the box' },
    // Prices confirmed by Calvin Dec 9 (in store only).
    ready: true,
    added: '2026-12-08',
  },
  {
    id: 'bon-a-pet-treat',
    shop: 'Bon A-Pet-Treat! Pet Store & Bakery',
    gift: 'Christmas cookies and variety packs for dogs',
    price: 'Cookies from $2.85',
    kind: 'Food & treats',
    line: 'Hand-decorated holiday cookies for dogs (reindeer, gingerbread pups, candy canes) from a Calgary pet bakery. Grab a few singles for stockings or a variety pack.',
    url: 'https://www.petbakery.ca',
    where: 'Bowness, Britannia and both Calgary Farmers\' Markets, or online at petbakery.ca',
    image: { src: '/images/gift-guide/bon-a-pet-treat.webp', alt: 'Decorated Christmas dog cookies shaped like reindeer, bears, gingerbread and candy canes' },
    // Gift + price from their marketing team by email Dec 9 (photo theirs).
    ready: true,
    added: '2026-12-09',
  },
  {
    id: 'bowness-soapworks',
    shop: 'Bowness Soapworks',
    gift: 'Soap Club subscription (3 bars)',
    price: '$45 every 3 months',
    kind: 'Style',
    line: 'Three handmade, adventure-inspired soaps delivered every three months, plus member-only perks and $25 off their soap-making workshops. No commitment, and you can skip a shipment.',
    url: 'https://bownesssoapworks.com/products/3-bars',
    where: 'Order online at bownesssoapworks.com',
    image: { src: '/images/gift-guide/bowness-soapworks.webp', alt: 'Three Bowness Soapworks handmade soap bars beside their kraft shipping box' },
    also: ['6-bar Soap Club, $76.50 (free delivery)', '9-bar Soap Club, $108 (free delivery)'],
    // Melba asked for the 3 Bar Soap Club Subscription, Dec 10; details + photo from their site.
    ready: true,
    added: '2026-12-10',
  },
  {
    id: 'humane-thrift',
    shop: 'Humane The Thrift Store',
    gift: 'Vintage 90s Marilyn Monroe gift bags',
    price: '$16 to $18',
    kind: 'Style',
    line: 'Authentic 90s Marilyn Monroe gift bags, a fun one-of-a-kind way to wrap a present (or the present itself for a collector). Found at a curated Kensington thrift store with quality clothing, accessories and homegoods.',
    url: 'https://www.humanethrift.ca/',
    where: 'In store at 1431 Kensington Road NW',
    image: { src: '/images/gift-guide/humane-thrift.webp', alt: 'Three vintage Marilyn Monroe gift bags on the counter at Humane The Thrift Store' },
    // Minal sent the gift, price and photo Dec 10; address from the Kensington BIA directory.
    ready: true,
    added: '2026-12-10',
  },
  {
    id: 'hammer-and-chip',
    shop: 'Hammer & Chip Coffee',
    gift: 'Starlight Blend, holiday light roast (340 g)',
    price: '$20.95',
    kind: 'Drinks',
    line: 'A limited-edition coffee from Yirgacheffe, Ethiopia: a silky, sweet and floral welcome to the holiday season, with hints of vanilla, honey, sweet peach and delicate flowers, from small family farms.',
    url: 'https://hammerandchip.com/',
    where: 'Order online, roasted to order with fast, free local delivery',
    image: { src: '/images/gift-guide/hammer-and-chip-starlight.webp', alt: 'A bag of Hammer & Chip Starlight Blend light roast coffee, 340 grams' },
    // David sent the gift, price, copy and photo Dec 10 (asked us to use them as is).
    ready: true,
    added: '2026-12-10',
  },
  {
    id: 'be-brave',
    shop: 'Be Brave',
    gift: 'Home fragrance in a handmade concrete jar, Neroli + Lemon',
    price: '$50',
    kind: 'Style',
    line: 'A warm, delicious-smelling home fragrance in a handmade concrete jar brought from Ukraine. The jar is made to be kept: buy a refill when it runs out, so the gift lives on long after the holidays.',
    url: 'https://bebraveukrainian.ca/products/home-fragrance-neroli-lemon',
    where: 'Be Brave concept store, 1018 9 Ave SE (Inglewood), or online',
    image: { src: '/images/gift-guide/be-brave-neroli-lemon.webp', alt: 'Neroli + Lemon home fragrance with a concrete cap, reeds and its box beside a lemon' },
    // Yana sent the gift, price, link and photo Dec 10. Be Brave represents 50+ Ukrainian designer brands.
    ready: true,
    added: '2026-12-10',
  },
  {
    id: 'kimis-bakehouse',
    shop: "Kimi's Bakehouse",
    gift: 'Buckets of Cheer, fudgy brownie bites',
    price: '$15',
    kind: 'Food & treats',
    line: 'Fudgy brownie bites you share straight from the bucket, in Cookies & Christmas Cream, Biscoff or s\'mores. An easy grab for a host, a teacher or the office.',
    url: 'https://www.kimisbakehouse.ca/shop/p/buckets-of-cheer-fudgy-brownie-buckets',
    where: 'Order online: free pickup in Shawnessy, local delivery Fridays and Saturdays',
    image: { src: '/images/gift-guide/kimis-buckets-of-cheer.webp', alt: "Three Kimi's Bakehouse buckets of brownie bites topped with Oreo, Biscoff and swirl, between two nutcrackers" },
    // Kimberly said yes Dec 11; price, flavours and pickup from the product page.
    ready: true,
    added: '2026-12-11',
  },
  {
    id: 'monster-hobbies',
    shop: 'Monster Hobbies',
    gift: 'AMT 1957 Ford C-600 "Holiday Hauler" Coca-Cola model truck kit (1/25 scale)',
    price: '$112',
    kind: 'Toys & hobbies',
    line: 'A Coca-Cola delivery truck with Santa on the side, as a 1/25 scale model kit to build over the holidays. For the model builder, or anyone who still remembers the Christmas trucks. Mention CalgaryWatch for 10% off until Dec 31.',
    url: 'https://www.monster-hobbies.ca/',
    where: 'Monster Hobbies, High River (Bay #1, 127 3rd Ave SW) or online with code "Calgary Watch" for 10% off until Dec 31',
    image: { src: '/images/gift-guide/monster-hobbies-holiday-hauler.webp', alt: 'AMT Holiday Hauler model kit box art: a red Coca-Cola Ford C-600 delivery truck with Santa on the side, in snow' },
    // Trevor picked it Dec 11 and gave the price and the 10% CalgaryWatch code himself.
    ready: true,
    added: '2026-12-11',
  },
  {
    id: 'juniper-creek',
    shop: 'Juniper Creek',
    gift: '"The Basics" soap set: a cold-pressed bar, a linen wash cloth and a bamboo soap stand',
    price: '$29',
    kind: 'Style',
    line: 'Small-batch, cold-pressed soap made in the shop, tied up with a linen wash cloth and a compressed bamboo stand that makes the bar last. Everything you need to switch to bar soap, or a nice upgrade if you already have. Mention CalgaryWatch for 15% off.',
    url: 'https://www.junipercreek.studio/',
    where: 'Juniper Creek, Rodeo Plaza, 601 1st Street SW, High River (mention CalgaryWatch for 15% off)',
    image: { src: '/images/gift-guide/juniper-creek-the-basics.webp', alt: 'Juniper Creek Naturals Citrus Hill soap bar tied with twine to a linen wash cloth on a dark soap stand' },
    // Kim picked it Dec 11 and gave the price and the 15% CalgaryWatch offer herself.
    ready: true,
    added: '2026-12-11',
  },
  {
    id: 'music-central',
    shop: 'Music Central (powered by Rock Academy)',
    gift: 'Gift certificate for four 30-minute music lessons',
    price: '$140',
    kind: 'Experiences',
    line: 'Four one-on-one lessons in guitar, bass, drums, vocals, piano, violin, flute or ukulele, at a music school with 35+ years in Okotoks, now with Rock Academy band programs and student shows.',
    url: 'https://www.rockacademy.ca/',
    where: 'Music Central, 20 Crystalridge Dr, Okotoks. Buy by email (musiccentral@telus.net) or call 403-938-2700',
    image: { src: '/images/gift-guide/music-central-lessons.webp', alt: 'Music Central and Rock Academy gift certificate styled as a concert ticket: music lessons, four 30 minute sets' },
    // Mike Sands (owner) picked it Dec 14 and gave the price and how to buy himself.
    ready: true,
    added: '2026-12-14',
  },
  {
    id: 'jaybee-design',
    shop: 'Jaybee Design',
    gift: 'Holiday greeting cards, designed and printed in Calgary',
    price: '$6 each',
    kind: 'Style',
    line: 'Illustrated holiday cards like "Let\'s Ring In The Holiday Season!", designed, printed and packaged in-house in Calgary. All cards, stickers and notepads are buy 4, get 1 free, no code needed. Holiday gift tags and gift bags too.',
    url: 'https://www.jaybeedesign.ca/',
    where: 'Online at jaybeedesign.ca, with local pickup at the Manchester warehouse or Silverado (leave your choice in the checkout notes)',
    image: { src: '/images/gift-guide/jaybee-holiday-cards.webp', alt: 'Jaybee Design holiday card reading "Let\'s Ring In The Holiday Season!" with gold bells and red bows on a green striped background' },
    also: ['Holiday gift labels, $8', 'Places of Canada 2027 desktop calendar, $25'],
    // Jaclyn Daw (owner) said yes Dec 15 and asked us to pick from her site; prices from jaybeedesign.ca.
    ready: true,
    added: '2026-12-15',
  },
  {
    id: 'locker-dozen',
    shop: 'Locker Dozen',
    gift: 'A mystery box of 12 wrapped finds, with a gift certificate to print tonight',
    price: '$99 shipped · $84 picked up in Calgary',
    kind: 'Toys & hobbies',
    line: 'Twelve second-hand surprises from an abandoned storage locker, each one wrapped, with rules for a family game. Print the certificate for under the tree; the box arrives by February 26. They bid on the locker January 26, once 15 boxes sell. No locker by February 2 means a full refund.',
    url: 'https://lockerdozen.com/family?utm_source=calgarywatch&utm_medium=referral&utm_campaign=gift-guide',
    where: 'Order online at lockerdozen.com, tax included',
    image: { src: '/images/gift-guide/locker-dozen.webp', alt: 'Printable Locker Dozen gift certificate that says twelve wrapped surprises are on their way to you' },
    // CalgaryWatch client; partnership approved by Aldo Dec 23, so it carries the partner label.
    editorsPick: true,
    ready: true,
    added: '2026-12-23',
  },
];
