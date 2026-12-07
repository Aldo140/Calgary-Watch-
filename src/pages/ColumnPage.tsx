import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, DoorClosed, ShieldCheck } from 'lucide-react';
import { SiteLayout } from '../components/site/SiteLayout';
import { PageHero } from '../components/site/PageHero';
import { columnBySlug, trackColumnLink } from '../lib/columns';
import { calgaryDateTimeFormat } from '../lib/calgaryTz';
import NotFoundPage from './NotFoundPage';
import '../styles/brand-page.css';
import '../styles/column.css';

const longDate = calgaryDateTimeFormat('en-CA', { timeZone: 'America/Edmonton', month: 'long', day: 'numeric', year: 'numeric' });
const dateOf = (iso: string) => longDate.format(new Date(`${iso}T12:00:00-06:00`));

/** /advice/:slug — "Ask a pro": a Calgary tradesperson's own advice, approved by them. */
export default function ColumnPage() {
  const { slug } = useParams();
  const c = columnBySlug(slug);
  if (!c) return <NotFoundPage />;
  const out = (id: string) => () => trackColumnLink(c, id);

  return (
    <SiteLayout>
      <div className="bp col">
      <PageHero
        id="column-title"
        kicker="Ask a pro · Home safety"
        title={c.title}
        lead={c.dek}
        city={false}
        facts={<>
          <li><b>{c.author.name}</b><span>{c.author.role}, {c.author.business}</span></li>
          <li><b>{dateOf(c.published)}</b><span>Published</span></li>
        </>}
      />
      <article className="col-wrap cw-wrap" aria-labelledby="column-title">
        <p className="col-byline">By <strong>{c.author.name}</strong>, {c.author.role}, <a href={c.author.url} target="_blank" rel="noopener" onClick={out('byline')}>{c.author.business}</a></p>
        <div className="col-body">
          {c.body.map((b, i) => {
            if (b.kind === 'h') return <h2 key={i}>{b.text}</h2>;
            if (b.kind === 'photo') return (
              <figure key={i} className="col-photo">
                <img src={b.src} alt={b.alt} width={893} height={1600} loading="lazy" decoding="async" />
                <figcaption>{b.caption} <small>{b.credit}</small></figcaption>
              </figure>
            );
            return <p key={i}>{b.text}</p>;
          })}
        </div>

        <aside className="col-try" aria-label="Try this tonight">
          <DoorClosed size={28} aria-hidden="true" />
          <div>
            <p className="col-try-label">Try this tonight</p>
            <p>{c.tryThis}</p>
          </div>
        </aside>

        <footer className="col-bio">
          <p>{c.bio} <a href={c.author.url} target="_blank" rel="noopener" onClick={out('bio')}>{new URL(c.author.url).hostname.replace(/^www\./, '')} <ArrowUpRight size={14} aria-hidden="true" /></a></p>
          <p className="col-bio-links">
            <Link to={`/local/${c.profileId.replace(/^biz-/, '')}`} onClick={out('profile')}>{c.author.business} on CalgaryWatch</Link>
            {c.safetyTopic ? <Link to={`/safety/${c.safetyTopic}`} onClick={out('safety')}><ShieldCheck size={15} aria-hidden="true" /> Calgary break-ins: what to do</Link> : null}
          </p>
        </footer>

        <section className="col-sources" aria-labelledby="col-sources-h">
          <h2 id="col-sources-h">Official pages mentioned</h2>
          <ul>
            {c.sources.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noopener" onClick={out(s.publisher)}>{s.publisher}: {s.label}</a></li>)}
          </ul>
          <p className="col-note">Written by {c.author.name} and lightly edited by CalgaryWatch with the author’s OK. Nobody paid for this column. Have a trade tip Calgarians should know? Email aldo@calgarywatch.ca.</p>
        </section>
      </article>
      </div>
    </SiteLayout>
  );
}
