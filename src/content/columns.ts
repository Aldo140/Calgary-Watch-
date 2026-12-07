/**
 * CalgaryWatch "Ask a pro" columns (/advice/:slug): practical advice written
 * by a Calgary tradesperson in their own words, lightly edited by us and
 * approved by the author before it goes up. Never paid for, never a sales
 * pitch. The byline and bio are the author's; CalgaryWatch only adds the
 * official links (e.g. Calgary Police tips) the author cites.
 *
 * Body blocks are plain text. `photo` blocks need the author's OK to publish.
 */

export type ColumnBlock =
  | { kind: 'p'; text: string }
  | { kind: 'h'; text: string }
  | { kind: 'photo'; src: string; alt: string; caption: string; credit: string };

export interface ColumnSource { label: string; url: string; publisher: string }

export interface Column {
  slug: string;
  title: string;
  dek: string;
  published: string;
  updated: string;
  seo: { title: string; description: string };
  author: { name: string; role: string; business: string; url: string };
  /** The author's business on /local, which carries a link to the column. */
  profileId: string;
  /** /safety topic the column belongs next to. */
  safetyTopic?: string;
  body: ColumnBlock[];
  /** Ends the column; links to the author's site. */
  bio: string;
  /** The one thing to do tonight, shown as a callout. */
  tryThis: string;
  /** Official pages the author cites or readers can check, never the author's own claims. */
  sources: ColumnSource[];
}

export const ARCH_AND_BOW_GATE_LATCH: Column = {
  slug: 'calgary-back-yard-gate-latch',
  title: 'The first thing I check in a Calgary back yard: the gate latch',
  dek: 'A Calgary fence builder on the latch, the gate posts and the one test to do tonight.',
  published: '2026-12-07',
  updated: '2026-12-07',
  seo: {
    title: 'Back Yard Gate Security in Calgary: A Fence Builder’s Advice | CalgaryWatch',
    description: 'A Calgary fence builder on why the gate latch matters most for back yard security, which latch to use, frost-line gate posts, lights and the lane-side test.',
  },
  author: { name: 'Iqbal Maan', role: 'Owner', business: 'Arch & Bow Exteriors', url: 'https://archandbow.ca' },
  profileId: 'biz-arch-and-bow-exteriors',
  safetyTopic: 'break-ins',
  body: [
    { kind: 'p', text: 'One of my clients had their barbecue stolen out of their back yard. They had cameras, and we saw it on the footage: someone opens the gate, walks in, picks up the barbecue and walks out with it. The camera recorded the whole thing, and they still lost the barbecue.' },
    { kind: 'p', text: 'Their latch wasn’t locking properly. That was all it took.' },
    { kind: 'p', text: 'I’ve been around fences for almost five years, and when I walk into someone’s back yard, the gate latch is still the first thing I look at. Some people have the latch on the outside of the gate. Some latches are so wiggly they don’t lock at all. The Calgary Police Service break-and-enter tips put it in three words: “Lock your gates.” You can’t lock a latch that doesn’t hold.' },
    { kind: 'h', text: 'The latch I’d put on' },
    { kind: 'p', text: 'Skip the cheap gravity latch with a string hanging over the top. Anyone in the lane can pull the string or reach over and lift it.' },
    { kind: 'p', text: 'Put on a latch that locks with a key, mounted on the yard side. The one I’d pick is a D&D LokkLatch. It locks with a key, so you don’t need a padlock, and it adjusts up and down and side to side. That matters in Calgary, because gates move a little every winter, and you can line the latch back up instead of buying a new one.' },
    { kind: 'p', text: 'What it can’t fix is a gate post that has moved a lot. That’s the next part.' },
    { kind: 'h', text: 'Gate posts go below the frost line' },
    { kind: 'p', text: 'What I tell people: at least on your gates, get the posts below the frost line. If the gate posts are too shallow, freeze and thaw moves them over time, and when the posts move, the gate moves with them.' },
    { kind: 'p', text: 'Sometimes the post heaves toward the opening and the gate won’t even close. Sometimes it goes the other way. On my own gate it went the other way, and the latch and the gate ended up 6 inches apart. No latch closes that.' },
    { kind: 'photo', src: '/images/columns/arch-and-bow-gate-gap.webp', alt: 'A tape measure across the gap between a wooden gate and its post, with the black latch about 6 inches from the catch', caption: 'A gate that moved over the winter and now sits about 6 inches off its latch.', credit: 'Photo: Iqbal Maan, Arch & Bow Exteriors' },
    { kind: 'p', text: 'On a wood gate, look at the diagonal brace too. It should run up from the bottom hinge corner to the top latch corner. Put it in the other way and it pulls the gate down instead of holding it up.' },
    { kind: 'p', text: 'Before anyone digs a post hole, call Utility Safety Partners for a free locate at 1-800-242-3447. We request locates on every fence, and we don’t dig until they’re done.' },
    { kind: 'h', text: 'Chain-link, cameras and lights' },
    { kind: 'p', text: 'If you’re on an acreage, or you’re protecting something valuable and want barbed wire on top, go chain-link. For most back yards, though, I find it a bit boring. A back yard fence can go up to 2 m (6 ft 6 in) in Calgary without a permit, and that’s plenty for most yards.' },
    { kind: 'p', text: 'Cameras and lights work pretty well. If your lights are on, people usually assume someone’s home and awake. Motion lights or lights on a timer are the way to go. Just aim them at your own yard: lights shining all night into your neighbour’s bedroom are a different problem.' },
    { kind: 'p', text: 'And put the ladder away. A ladder leaning on the garage makes any fence easy to get over.' },
    { kind: 'h', text: 'A back yard isn’t a truck yard' },
    { kind: 'p', text: 'Commercial yards are built for one job. Some have 8- or 9-foot fences around them. In trucking yards, burglars open up trailers and take what’s inside, so that fence is there for security and nothing else.' },
    { kind: 'p', text: 'Home fences are different. You still want yours to keep people out, but we build them to blend with the yard so they look good, and so it feels better when you’re sitting out there.' },
  ],
  tryThis: 'Tonight, close your back gate, walk around to the lane side and try to open it without a key. If it opens, start with the latch.',
  bio: 'Iqbal Maan owns Arch & Bow Exteriors, a fence and deck builder in Calgary and Airdrie.',
  sources: [
    { label: 'Break and enter prevention tips', url: 'https://www.calgarypolice.ca/public-safety/crime-prevention/home-and-business-safety-tips/break-and-enter-prevention-tips.html', publisher: 'Calgary Police Service' },
    { label: 'Request a locate (Click Before You Dig)', url: 'https://utilitysafety.ca/', publisher: 'Utility Safety Partners' },
    { label: 'Fences and retaining walls', url: 'https://www.calgary.ca/development/home-building/fences.html', publisher: 'City of Calgary' },
  ],
};

export const COLUMNS: Column[] = [ARCH_AND_BOW_GATE_LATCH];
