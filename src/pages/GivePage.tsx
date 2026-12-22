import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, MapPin } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { PageHero } from '../components/site/PageHero';
import { GIVE_CHECKED_ON, GIVE_HOSTS, GIVE_ORGS } from '../content/give';
import '../styles/network.css';

const mapUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const checked = new Date(`${GIVE_CHECKED_ON}T12:00:00-06:00`).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Edmonton' });

/**
 * /give: Calgary Gives. What seven Calgary charities ask for this winter, where
 * to drop it off and how to give or volunteer, each line from the charity's own
 * page (src/content/give.ts). Network members who host a drop-off appear once
 * the charity agrees.
 */
export default function GivePage() {
  const today = new Date().toISOString().slice(0, 10);
  const hosts = GIVE_HOSTS.filter((h) => h.until >= today);
  return (
    <SiteLayout>
      <div className="bp nw gv">
        <PageHero
          id="gv-title"
          kicker="Calgary Gives"
          title={<>Where to help in Calgary <span>this winter.</span></>}
          lead={<>What Calgary’s shelters and food bank are asking for right now, where to drop it off, and how to give or volunteer. Every item comes from the charity’s own page, checked {checked}.</>}
          ctas={<>
            <a className="bp-btn bp-btn-primary" href="#gv-orgs">See what’s needed <ArrowUpRight size={18} aria-hidden="true" /></a>
            <Link className="bp-btn" to="/network">Businesses: host a drop-off</Link>
          </>}
        />

        <div className="cw-wrap">
          <section className="bp-section" aria-labelledby="gv-orgs-title" id="gv-orgs">
            <div className="bp-head">
              <h2 id="gv-orgs-title">What they’re <span>asking for.</span></h2>
              <p>Money is always welcome too; it buys what’s short in bulk.</p>
            </div>
            <div className="gv-list">
              {GIVE_ORGS.map((o) => (
                <article className="gv-org" key={o.slug} id={o.slug} aria-labelledby={`${o.slug}-h`}>
                  <header>
                    <h3 id={`${o.slug}-h`}>{o.name}</h3>
                    <p>{o.what}</p>
                  </header>
                  {o.note && o.note.until >= today ? <p className="gv-note"><Clock size={16} aria-hidden="true" /> {o.note.text}</p> : null}
                  <div className="gv-cols">
                    <div>
                      <h4>Needed now</h4>
                      <ul className="gv-needs">{o.needs.map((n) => <li key={n}>{n}</li>)}</ul>
                      {o.rules ? <p className="gv-rules">{o.rules}</p> : null}
                    </div>
                    <div>
                      <h4>Drop off</h4>
                      {o.dropOffs.length ? (
                        <ul className="gv-drops">
                          {o.dropOffs.map((d) => (
                            <li key={d.address}>
                              <a href={mapUrl(d.address)} target="_blank" rel="noopener"><MapPin size={16} aria-hidden="true" /><span><strong>{d.name}</strong>{d.address}</span></a>
                              {d.hours ? <small>{d.hours}</small> : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {o.dropOffNote ? <p className="gv-rules">{o.dropOffNote}</p> : null}
                      <div className="gv-actions">
                        <a className="bp-btn bp-btn-primary" href={o.donateUrl} target="_blank" rel="noopener">Give money <ArrowUpRight size={16} aria-hidden="true" /></a>
                        {o.volunteerUrl ? <a className="bp-btn" href={o.volunteerUrl} target="_blank" rel="noopener">Volunteer</a> : null}
                      </div>
                    </div>
                  </div>
                  <p className="gv-src">From {o.source.map((s, i) => <span key={s.url}>{i ? ' and ' : ''}<a className="bp-link" href={s.url} target="_blank" rel="noopener">{s.label}</a></span>)}.</p>
                </article>
              ))}
            </div>
          </section>

          <section className="bp-section" aria-labelledby="gv-hosts">
            <div className="bp-head">
              <h2 id="gv-hosts">Local businesses <span>collecting.</span></h2>
              <p>Drop-offs hosted by CalgaryWatch Network members.</p>
            </div>
            {hosts.length ? (
              <ul className="nw-perks">
                {hosts.map((h) => (
                  <li key={h.business + h.org}><a href={h.url} target="_blank" rel="noopener"><strong>{h.business}</strong><span>Collecting for {h.org} at {h.address}, until {h.until}</span></a></li>
                ))}
              </ul>
            ) : (
              <div className="nw-empty">
                <p><strong>Run a Calgary business?</strong> Host a collection box for one of these charities and we’ll put you here and on @calgarydaily. <Link className="bp-link" to="/network">Tell us through the network</Link> and we’ll check the details with the charity first.</p>
              </div>
            )}
          </section>

          <p className="gv-fine">CalgaryWatch isn’t connected to these charities and doesn’t handle donations. Needs change fast in cold snaps; the charity’s own page is always the latest word.</p>

          <nav className="bp-more" aria-label="More from CalgaryWatch">
            <Link to="/network"><strong>The CalgaryWatch Network</strong><span>Free intros for Calgary businesses</span><ArrowUpRight size={18} aria-hidden="true" /></Link>
            <Link to="/events"><strong>Events</strong><span>What’s on, day by day</span><ArrowUpRight size={18} aria-hidden="true" /></Link>
            <Link to="/neighbourhoods"><strong>Neighbourhoods</strong><span>Guides, community by community</span><ArrowUpRight size={18} aria-hidden="true" /></Link>
          </nav>
        </div>
      </div>
    </SiteLayout>
  );
}
