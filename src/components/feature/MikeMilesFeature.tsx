import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { SiteLayout } from '../site/SiteLayout';
import { entityPath } from '../../lib/discovery';
import { trackFeatureLink } from '../../lib/features';
import type { Feature } from '../../content/features';
import type { DiscoveryEntity } from '../../types/discovery';
import '../../styles/feature-mikemiles.css';

const IMG = '/images/features/mike-miles';
const SITE = 'https://mikemiles.com/';
const PHONE = '403-244-8424';
const MAP = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Mike Miles Muay Thai & Kickboxing, 6041 6 St SE, Calgary, AB T2H 1L8');

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Gym hours from mikemiles.com, as decimal hours, so the week can be drawn on a 9 am to 9 pm axis. */
const WEEK: { day: string; short: string; open: [number, number][]; label: string }[] = [
  { day: 'Monday', short: 'Mon', open: [[9.5, 14], [16.5, 21]], label: '9:30 am–2 pm · 4:30–9 pm' },
  { day: 'Tuesday', short: 'Tue', open: [[11, 14], [16.5, 21]], label: '11 am–2 pm · 4:30–9 pm' },
  { day: 'Wednesday', short: 'Wed', open: [[9.5, 14], [16.5, 21]], label: '9:30 am–2 pm · 4:30–9 pm' },
  { day: 'Thursday', short: 'Thu', open: [[11, 14], [16.5, 21]], label: '11 am–2 pm · 4:30–9 pm' },
  { day: 'Friday', short: 'Fri', open: [[9.5, 14], [16.5, 21]], label: '9:30 am–2 pm · 4:30–9 pm' },
  { day: 'Saturday', short: 'Sat', open: [[9, 15]], label: '9 am–3 pm' },
  { day: 'Sunday', short: 'Sun', open: [[9.5, 10.5]], label: '9:30–10:30 am' },
];
const AXIS_FROM = 9, AXIS_TO = 21;
const pct = (h: number) => ((h - AXIS_FROM) / (AXIS_TO - AXIS_FROM)) * 100;

function todayInCalgary(now = new Date()): string {
  try { return new Intl.DateTimeFormat('en-CA', { weekday: 'long', timeZone: 'America/Edmonton' }).format(now); } catch { return DAYS[now.getDay()]; }
}

const CLASSES = [
  { name: 'Beginners', line: 'Your first five classes. Punches, kicks, knees and elbows, broken down so nobody gets thrown in the deep end.', img: `${IMG}/pads-with-mike.webp`, alt: 'Ajarn Mike Miles holding pads for a student', tag: 'Start here' },
  { name: 'Mixed Muay Thai', line: 'Technique and fitness together, once your first five are done. Every fitness level.', img: `${IMG}/pad-rounds.webp`, alt: 'Students working pad rounds in the gym', tag: 'All levels' },
  { name: 'Cardio kickboxing', line: 'Heavy bags, partner drills, body weight and free weights. Pure conditioning.', img: `${IMG}/kick-on-pads.webp`, alt: 'A student throwing a kick on the pads', tag: 'Fitness' },
  { name: 'Kids 5–12', line: 'Self-defence, respect and confidence, several times a week. Confident kids aren’t bullied.', img: `${IMG}/kids-class.webp`, alt: 'Kids in gloves practising punches in the kids class', tag: 'Kids' },
  { name: 'Teens 13–17', line: 'Technique drills with partners, pads and sparring, coached by fighters who came up through the juniors.', img: `${IMG}/teen-pads.webp`, alt: 'A teen student striking the pads', tag: 'Teens' },
  { name: 'Sparring', line: 'Technical and controlled. Egos stay at the door, no hard sparring, so everybody gets better.', img: `${IMG}/sparring-class.webp`, alt: 'Two students sparring with pads in the gym', tag: 'Experienced' },
];

const QUOTES = [
  { q: 'Learning from Mike directly, plus the other trainers, has been a first class experience. I’d highly recommend this gym to anyone looking to get into Muay Thai, no matter what experience level you are.', by: 'Domenic Iandolo' },
  { q: 'The best community I’ve ever been a part of.', by: 'Brennen French' },
  { q: 'Very high quality coaching. If you’re looking to get started this is the place to go.', by: 'Andrew Saranchuk' },
];

/** A strip of the Thai flag (red, white, blue, white, red) used as the brand band, like the walls of the gym. */
function ThaiBand() {
  return <div className="mm-band" aria-hidden="true"><i /><i /><i /><i /><i /></div>;
}

/** CalgaryWatch Featured page for Mike Miles Muay Thai & Kickboxing, built in the gym's own look: crest, Thai flag colours, fight posters. */
export default function MikeMilesFeature({ f, profile }: { f: Feature; profile?: DiscoveryEntity }) {
  const out = (id: string) => () => trackFeatureLink(f, id);
  const today = todayInCalgary();
  const todayRow = WEEK.find(w => w.day === today);

  return (
    <SiteLayout>
      <article className="mm">
        {/* Hero: his own January call to arms, a real Team Miles fight photo, the crest. */}
        <header className="mm-hero">
          <img className="mm-hero-bg" src={`${IMG}/in-the-gym.webp`} alt="" width={1800} height={1350} fetchPriority="high" />
          <div className="mm-grain" aria-hidden="true" />
          <div className="mm-wrap mm-hero-in">
            <div className="mm-hero-copy">
              <p className="mm-chips"><span>{f.label}</span><span>{f.season}</span></p>
              <img className="mm-crest" src={f.brand.logo} alt={f.brand.logoAlt} width={400} height={354} />
              <p className="mm-kicker">Mike Miles Muay Thai &amp; Kickboxing · Calgary since 1977</p>
              <h1 className="mm-h1">
                <span>New year.</span>
                <span className="is-outline">New goals.</span>
                <span className="is-red">Unleash your warrior spirit.</span>
              </h1>
              <p className="mm-dek">{f.dek}</p>
              <div className="mm-ctas">
                <a className="mm-btn is-red" href={SITE} target="_blank" rel="noopener noreferrer" onClick={out('hero-book')}>Book your free first class <ArrowUpRight size={18} aria-hidden="true" /></a>
                <a className="mm-btn" href={`tel:${PHONE.replace(/\D/g, '')}`} onClick={out('hero-phone')}><Phone size={17} aria-hidden="true" /> {PHONE}</a>
              </div>
            </div>
            <figure className="mm-hero-shot">
              <img src={`${IMG}/flying-knee.webp`} alt="A Team Miles fighter throwing a flying knee in the ring on fight night" width={864} height={1080} />
              <span className="mm-seal" aria-label="Your first class is free"><b>First class</b><strong>Free</strong></span>
            </figure>
          </div>
          <ThaiBand />
        </header>

        <div className="mm-ticker" aria-label="Simply the best. The teacher’s teacher. World-class instruction since 1977.">
          <div className="mm-ticker-track" aria-hidden="true">
            {Array.from({ length: 2 }, (_, k) => (
              <span key={k}>
                <b>Simply the best</b><i>◆</i><b>The teacher’s teacher</b><i>◆</i><b>World-class instruction since 1977</b><i>◆</i><b>4× pro world champion</b><i>◆</i><b>Almost 40 world champions coached</b><i>◆</i>
              </span>
            ))}
          </div>
        </div>

        {/* How a beginner starts: five rounds, then the mixed classes. */}
        <section className="mm-start" aria-labelledby="mm-start-h">
          <div className="mm-wrap mm-start-in">
            <div>
              <h2 id="mm-start-h" className="mm-h2">Your journey starts with <em>one decision.</em></h2>
              <p className="mm-lead">Every new member starts with five beginner classes that break down punching, kicking, knees and elbows. You don’t need any gear for the first five. Then you join the mixed classes with everyone else.</p>
              <ol className="mm-rounds" aria-label="How you start">
                {[1, 2, 3, 4, 5].map(n => <li key={n}><span>Round</span><b>{n}</b></li>)}
                <li className="is-final"><span>Then</span><b>Mixed classes</b></li>
              </ol>
              <p className="mm-nogear">No gear needed for rounds 1 to 5</p>
            </div>
            <div className="mm-tickets" aria-label="Ways to start">
              <div className="mm-ticket is-hot"><span>Your first class</span><b>Free</b><small>Book online or call</small></div>
              <div className="mm-ticket"><span>5-class pack</span><b>$125</b><small>+ GST</small></div>
              <div className="mm-ticket"><span>10-class pack</span><b>$225</b><small>+ GST</small></div>
              <div className="mm-ticket"><span>Adult drop-in</span><b>$30</b><small>Teen $25 · Child $20</small></div>
              <p className="mm-fine-note">Pack prices are the gym’s current holiday deal. Adult memberships from $480 for 3 months. All prices plus GST.</p>
            </div>
          </div>
        </section>

        {/* Mike Miles Productions: January fight night. */}
        <section className="mm-fight" aria-labelledby="mm-fight-h">
          <img className="mm-fight-bg" src={`${IMG}/ring-fighter.webp`} alt="" width={816} height={1008} loading="lazy" />
          <div className="mm-wrap mm-fight-in">
            <p className="mm-presents">Mike Miles Presents</p>
            <h2 id="mm-fight-h" className="mm-fight-title">First Blood</h2>
            <p className="mm-fight-sub">Challenger Global Grand Prix #37</p>
            <div className="mm-fight-date"><b>Sat</b><strong>Jan 23</strong><b>2027</b></div>
            <p className="mm-fight-venue">Calgary · venue to be announced</p>
            <ul className="mm-fight-next" aria-label="Later in 2027">
              <li><b>Mayhem</b><span>Sat Mar 20 · Deerfoot Inn &amp; Casino</span></li>
              <li><b>Outbreak</b><span>Sat Oct 16 · Deerfoot Inn &amp; Casino</span></li>
            </ul>
            <p className="mm-fight-ask"><Mail size={16} aria-hidden="true" /> Want to fight? <a href="mailto:mike@mikemiles.com" onClick={out('fight-email')}>mike@mikemiles.com</a></p>
          </div>
        </section>

        {/* Legacy: the magazine covers and the belt. */}
        <section className="mm-legacy" aria-labelledby="mm-legacy-h">
          <div className="mm-wrap mm-legacy-in">
            <div className="mm-covers" aria-hidden="true">
              <img className="is-a" src={`${IMG}/round-one-k2.webp`} alt="" width={768} height={1008} loading="lazy" />
              <img className="is-b" src={`${IMG}/round-one-fight-of-the-year.webp`} alt="" width={784} height={1008} loading="lazy" />
              <img className="is-c" src={`${IMG}/mike-miles-belt.webp`} alt="" width={500} height={753} loading="lazy" />
            </div>
            <div>
              <h2 id="mm-legacy-h" className="mm-h2 is-dark">The teacher’s <em>teacher.</em></h2>
              <p className="mm-lead is-dark">Ajarn Yai Mike Miles is a pioneer of Muay Thai in Canada, with a lifetime in the sport as a student, a professional fighter and a teacher. His coaches came up through his own classes, and many have fought in Thailand.</p>
              <dl className="mm-stats">
                <div><dt>Opened</dt><dd>1977</dd></div>
                <div><dt>Pro world titles</dt><dd>4</dd></div>
                <div><dt>Champions coached</dt><dd>~40</dd></div>
              </dl>
              <blockquote className="mm-quote">“Whether you’re stepping on the mat for the first time or preparing to compete on the world stage, this is where champions are made.”</blockquote>
            </div>
          </div>
        </section>

        <section className="mm-classes" aria-labelledby="mm-classes-h">
          <div className="mm-wrap">
            <h2 id="mm-classes-h" className="mm-h2">Find your <em>class.</em></h2>
            <ul className="mm-class-grid">
              {CLASSES.map(c => (
                <li key={c.name}>
                  <img src={c.img} alt={c.alt} width={640} height={800} loading="lazy" />
                  <div><span className="mm-tag">{c.tag}</span><h3>{c.name}</h3><p>{c.line}</p></div>
                </li>
              ))}
            </ul>
            <p className="mm-class-note">Thai pads, clinch and advanced sparring run for experienced students, and the fighters class is by invitation. Bring gloves and hand wraps once you’re past the beginner classes.</p>
          </div>
        </section>

        {/* The week drawn as open hours on a 9 am to 9 pm line. */}
        <section className="mm-week" aria-labelledby="mm-week-h">
          <div className="mm-wrap">
            <div className="mm-week-head">
              <h2 id="mm-week-h" className="mm-h2">Open <em>seven days.</em></h2>
              {todayRow ? <p className="mm-today"><Clock size={16} aria-hidden="true" /> Today, {todayRow.day}: {todayRow.label}</p> : null}
            </div>
            <div className="mm-timetable" role="table" aria-label="Gym hours">
              <div className="mm-axis" aria-hidden="true"><span style={{ left: '0%' }}>9 am</span><span style={{ left: `${pct(12)}%` }}>noon</span><span style={{ left: `${pct(15)}%` }}>3 pm</span><span style={{ left: `${pct(18)}%` }}>6 pm</span><span style={{ left: '100%' }}>9 pm</span></div>
              {WEEK.map(w => (
                <div key={w.day} role="row" className={w.day === today ? 'mm-row is-today' : 'mm-row'}>
                  <span role="rowheader" className="mm-row-day">{w.short}</span>
                  <span role="cell" className="mm-row-track">
                    {w.open.map(([a, b]) => <i key={a} style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }} />)}
                    <span className="mm-sr">{w.label}</span>
                  </span>
                  <span className="mm-row-label" aria-hidden="true">{w.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mm-team" aria-labelledby="mm-team-h">
          <img className="mm-team-photo" src={`${IMG}/team-photo.webp`} alt="Team Miles lined up together in the gym under the Respect banner" width={1080} height={816} loading="lazy" />
          <div className="mm-wrap mm-team-in">
            <h2 id="mm-team-h" className="mm-team-title">Team Miles</h2>
            <ul className="mm-portraits" aria-label="Team Miles members">
              {[1, 2, 3, 4, 5, 6].map(n => <li key={n}><img src={`${IMG}/team-${n}.webp`} alt="A Team Miles member in a Mike Miles Muay Thai shirt" width={640} height={640} loading="lazy" /></li>)}
            </ul>
            <ul className="mm-quotes">
              {QUOTES.map(x => <li key={x.by}><blockquote>“{x.q}”</blockquote><p>{x.by}, member</p></li>)}
            </ul>
          </div>
        </section>

        <section className="mm-visit" aria-labelledby="mm-visit-h">
          <ThaiBand />
          <div className="mm-wrap mm-visit-in">
            <div>
              <h2 id="mm-visit-h" className="mm-h2"><span>Come try a class.</span> <em>It’s on us.</em></h2>
              <p className="mm-addr"><MapPin size={18} aria-hidden="true" /> 6041 6 St SE, Calgary · Manchester, just off Macleod Trail</p>
              <div className="mm-ctas">
                <a className="mm-btn is-red" href={SITE} target="_blank" rel="noopener noreferrer" onClick={out('visit-book')}>Book your free first class <ArrowUpRight size={18} aria-hidden="true" /></a>
                <a className="mm-btn" href={`tel:${PHONE.replace(/\D/g, '')}`} onClick={out('phone')}><Phone size={17} aria-hidden="true" /> {PHONE}</a>
                <a className="mm-btn" href={MAP} target="_blank" rel="noopener noreferrer" onClick={out('directions')}><MapPin size={17} aria-hidden="true" /> Directions</a>
              </div>
              <ul className="mm-links">
                {f.links.map(l => <li key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer" onClick={out(l.id)}>{l.label} <ArrowUpRight size={14} aria-hidden="true" /></a></li>)}
              </ul>
            </div>
            <img className="mm-visit-crest" src={f.brand.logo} alt="" width={400} height={354} loading="lazy" />
          </div>
          <div className="mm-wrap mm-fine">
            <p>{f.disclosure}</p>
            <p>Sources: {f.sources.map((s, i) => <span key={s.id}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}, {s.label}</a></span>)}</p>
            <nav className="mm-more" aria-label="More from CalgaryWatch">
              {profile ? <Link to={entityPath(profile)}>{profile.title} on CalgaryWatch Local</Link> : null}
              <Link to="/events">Everything on in Calgary this week</Link>
            </nav>
          </div>
        </section>

        <nav className="mm-dock" aria-label={`Quick actions for ${f.name}`}>
          <a href={SITE} target="_blank" rel="noopener noreferrer" onClick={out('dock-book')}>Free class</a>
          <a href={`tel:${PHONE.replace(/\D/g, '')}`} onClick={out('dock-phone')}><Phone size={17} aria-hidden="true" /> Call</a>
          <a href={MAP} target="_blank" rel="noopener noreferrer" onClick={out('dock-directions')}><MapPin size={17} aria-hidden="true" /> Map</a>
        </nav>
      </article>
    </SiteLayout>
  );
}
