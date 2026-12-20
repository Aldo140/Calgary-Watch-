/**
 * /ads-webinar/live: the one join link every webinar email carries. From 15
 * minutes before the start it forwards to the meeting (WEBINAR.joinUrl), so the
 * room can change without touching emails already scheduled.
 */
import { useEffect, useState } from 'react';
import { WEBINAR, googleCalendarUrl, livePhase } from '@/src/lib/adsWebinar';
import './adsWebinar.css';

export default function AdsWebinarLivePage() {
  const [phase, setPhase] = useState(() => livePhase());
  useEffect(() => {
    const id = window.setInterval(() => setPhase(livePhase()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (phase === 'open' && WEBINAR.joinUrl) window.location.replace(WEBINAR.joinUrl);
  }, [phase]);
  return (
    <div className="aw">
      <main className="aw-live-page">
        <div style={{ maxWidth: 560 }}>
          <p className="aw-eyebrow aw-live" style={{ justifyContent: 'center' }}><span className="aw-dot" />Free ads webinar</p>
          {phase === 'early' && (<>
            <h1 className="aw-h1">See you <em>{WEBINAR.whenShort.replace(', 12 pm MT', '')}</em>.</h1>
            <p className="aw-lead" style={{ margin: '0 auto 24px' }}>{WEBINAR.whenLabel}. This link opens the room 15 minutes before we start. Keep it handy.</p>
            <div className="aw-ctas" style={{ justifyContent: 'center' }}>
              <a className="aw-btn" href={googleCalendarUrl()} target="_blank" rel="noopener noreferrer">Add to calendar</a>
              <a className="aw-btn aw-btn-ghost" href="/ads-webinar">Not registered? Save a seat</a>
            </div>
          </>)}
          {phase === 'open' && (<>
            <h1 className="aw-h1">Taking you <em>in</em>…</h1>
            {WEBINAR.joinUrl
              ? <p className="aw-lead" style={{ margin: '0 auto 24px' }}>If nothing happens, <a href={WEBINAR.joinUrl}>tap here to join</a>.</p>
              : <p className="aw-lead" style={{ margin: '0 auto 24px' }}>The room link is on its way. Email aldo@calgarywatch.ca and we'll send it straight to you.</p>}
          </>)}
          {phase === 'ended' && (<>
            <h1 className="aw-h1">That one's <em>a wrap</em>.</h1>
            <p className="aw-lead" style={{ margin: '0 auto 24px' }}>Missed it? The session isn't recorded, but email aldo@calgarywatch.ca and we'll set up a short one on one rundown for your business.</p>
          </>)}
        </div>
      </main>
    </div>
  );
}
