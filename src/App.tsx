/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useAuth } from './components/FirebaseProvider';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { db } from '@/src/firebase';
import { collection, addDoc } from 'firebase/firestore';
import './styles/page-loader.css';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { installChunkRecovery, lazyWithRecovery as lazy, restoreRecoveredScroll } from '@/src/lib/chunkRecovery';
import { isUpdateReady, startVersionWatch } from '@/src/lib/appVersion';
import { logProductEvent } from '@/src/lib/productEvents';
import { installAmbientMotion } from '@/src/lib/ambientMotion';
import { SearchClickTracker } from '@/src/components/site/SearchClickTracker';

installChunkRecovery();
startVersionWatch();

// Lazy-load every page so the initial bundle stays minimal and module-eval
// failures (e.g. GSAP/Leaflet on Safari) are isolated to their own chunk.
// `lazy` here is lazyWithRecovery, which rides out deploys and dropped connections.
const SeoManager = lazy(() => import('./components/SeoManager'));
const AccountCompanion = lazy(() => import('./components/auth/AccountCompanion').then(module => ({ default: module.AccountCompanion })));
const LandingPage = lazy(() => import('@/src/pages/DiscoveryHomePage'));
const CommunityPage = lazy(() => import('@/src/pages/CommunityPage'));
const SubmitDiscoveryPage = lazy(() => import('@/src/pages/SubmitDiscoveryPage'));
const OrganizationPage = lazy(() => import('@/src/pages/OrganizationPage'));
const ClaimListingPage = lazy(() => import('@/src/pages/ClaimListingPage'));
const ClaimFinderPage = lazy(() => import('@/src/pages/ClaimFinderPage'));
const MarketHQPage = lazy(() => import('@/src/pages/MarketHQPage'));
const VendorApplyPage = lazy(() => import('@/src/pages/VendorApplyPage'));
const VendorDeskPage = lazy(() => import('@/src/pages/VendorDeskPage'));
const ForMarketsPage = lazy(() => import('@/src/pages/ForMarketsPage'));
const DiscoveryPage = lazy(() => import('@/src/pages/DiscoveryPage'));
const SearchPage  = lazy(() => import('@/src/pages/SearchPage'));
const MapPage     = lazy(() => import('@/src/pages/MapPage'));
const NotFoundPage = lazy(() => import('@/src/pages/NotFoundPage'));
const AboutPage   = lazy(() => import('@/src/pages/AboutPage'));
const AdminPage   = lazy(() => import('@/src/pages/AdminPage'));
const AdminUserListPage = lazy(() => import('@/src/pages/admin/AdminUserListPage'));
const AdminIncidentListPage = lazy(() => import('@/src/pages/admin/AdminIncidentListPage'));
const CoveragePage = lazy(() => import('@/src/pages/CoveragePage'));
const PrivacyPage  = lazy(() => import('@/src/pages/PrivacyPage'));
const PartnersPage = lazy(() => import('@/src/pages/PartnersPage'));
const DateNightPage = lazy(() => import('@/src/pages/DateNightPage'));
const GetawaysPage = lazy(() => import('@/src/pages/GetawaysPage'));
const HighwaysPage = lazy(() => import('@/src/pages/HighwaysPage'));
const NetworkPage = lazy(() => import('@/src/pages/NetworkPage'));
const GivePage = lazy(() => import('@/src/pages/GivePage'));
const GiftGuidePage = lazy(() => import('@/src/pages/GiftGuidePage'));
const BestOfPage = lazy(() => import('@/src/pages/BestOfPage'));
const SpotlightPage = lazy(() => import('@/src/pages/SpotlightPage'));
const FeaturePage = lazy(() => import('@/src/pages/FeaturePage'));
const ColumnPage = lazy(() => import('@/src/pages/ColumnPage'));
const SafetyPage = lazy(() => import('@/src/pages/SafetyPage'));
const NeighbourhoodWatchGuidePage = lazy(() => import('@/src/pages/NeighbourhoodWatchGuidePage'));
const AirdrieCrimeMapPage = lazy(() => import('@/src/pages/AirdrieCrimeMapPage'));
const CheckYourCommunityPage = lazy(() => import('@/src/pages/CheckYourCommunityPage'));
const UnsubscribePage = lazy(() => import('@/src/pages/UnsubscribePage'));
const PicksPage = lazy(() => import('@/src/pages/PicksPage'));
const PickDeskPage = lazy(() => import('@/src/pages/PickDeskPage'));
const PickReviewPage = lazy(() => import('@/src/pages/PickReviewPage'));
const PlansPage = lazy(() => import('@/src/pages/PlansPage'));
const AdsWebinarPage = lazy(() => import('@/src/pages/AdsWebinarPage'));
const AdsWebinarLivePage = lazy(() => import('@/src/pages/AdsWebinarLivePage'));

/**
 * Handles redirects from the 404.html hack.
 * This checks for the 'p' parameter in the URL and navigates to the correct internal route.
 */
function RedirectHandler() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const redirectPath = params.get('p');
    
    if (redirectPath) {
      // Convert the path back from the ~and~ encoding if used in your 404 script
      const cleanPath = redirectPath.replace(/~and~/g, '/');
      window.history.replaceState(null, '', cleanPath);
    }
  }, []);

  return null;
}

/**
 * PageTracker — enhanced analytics document written to `page_views` on every
 * unique pathname visit.  Fields collected:
 *   path         – current pathname
 *   referrer     – referring HOSTNAME only, never the full URL
 *   utm_source   – ?utm_source param, if present
 *   utm_medium   – ?utm_medium param, if present
 *   utm_campaign – ?utm_campaign param, if present
 *   traffic_source – bucketed label derived from referrer / UTM
 *   sessionId    – stable per-tab random ID (stored in sessionStorage)
 *   timestamp    – Unix ms
 */
function PageTracker() {
  const location = useLocation();
  useEffect(() => {
    if (!db || location.pathname.startsWith('/admin')) return;

    // ── Session ID ──────────────────────────────────────────────────────────
    // Stable for the browser tab's lifetime; regenerated on new tab/session.
    let sessionId = sessionStorage.getItem('cw_session_id');
    if (!sessionId) {
      sessionId = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('cw_session_id', sessionId);
    }

    // ── UTM params ──────────────────────────────────────────────────────────
    const searchParams = new URLSearchParams(location.search);
    const utm = (key: string) => (searchParams.get(key) ?? '').slice(0, 100);
    const utm_source   = utm('utm_source');
    const utm_medium   = utm('utm_medium');
    const utm_campaign = utm('utm_campaign');

    // ── Traffic source bucket ────────────────────────────────────────────────
    // Store only the referring hostname. The full referrer URL can carry search
    // terms, session tokens, and other PII in its query string, and the admin
    // panel only ever renders the hostname anyway. Search keywords are
    // deliberately NOT captured — see the organic-search panel in AdminPage,
    // which reports them as withheld.
    const rawReferrer = typeof document !== 'undefined' ? document.referrer : '';
    let referrer = '';
    let traffic_source = 'direct';
    const aiSources = ['chatgpt', 'openai', 'claude', 'anthropic', 'perplexity', 'copilot', 'gemini'];
    if (utm_source) {
      const normalizedSource = utm_source.toLowerCase();
      traffic_source = aiSources.some(source => normalizedSource.includes(source))
        ? 'ai_referral'
        : normalizedSource.includes('email')
        ? 'email'
        : utm_medium === 'social' || ['facebook','twitter','instagram','linkedin','tiktok'].includes(normalizedSource)
          ? 'social'
          : 'campaign';
    } else if (rawReferrer) {
      try {
        const refHost = new URL(rawReferrer).hostname.replace(/^www\./, '');
        referrer = refHost.slice(0, 200);
        if (aiSources.some(source => refHost.includes(source))) {
          traffic_source = 'ai_referral';
        } else if (['google.com','bing.com','duckduckgo.com','yahoo.com','ecosia.org'].some(s => refHost.includes(s))) {
          traffic_source = 'organic_search';
        } else if (['facebook.com','twitter.com','x.com','instagram.com','linkedin.com','reddit.com','tiktok.com'].some(s => refHost.includes(s))) {
          traffic_source = 'social';
        } else if (refHost !== window.location.hostname.replace(/^www\./, '')) {
          traffic_source = 'referral';
        }
      } catch {}
    }

    addDoc(collection(db, 'page_views'), {
      timestamp: Date.now(),
      path: location.pathname,
      referrer,
      utm_source,
      utm_medium,
      utm_campaign,
      traffic_source,
      sessionId,
    }).catch(() => {});
  }, [location.pathname]);
  return null;
}

/**
 * Shown when a later navigation waits on a page chunk. The first load is
 * covered by the splash in index.html instead, so this stays small: the
 * CalgaryWatch "C" drawing itself on the page's own cream background.
 */
function PageLoader() {
  return (
    <div className="cw-page-loader" role="status" aria-label="Loading">
      <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true">
        <path className="cw-page-loader-track" d="M36 11A17 17 0 1 0 38 34" />
        <path className="cw-page-loader-wave" d="M36 11A17 17 0 1 0 38 34" />
        <circle className="cw-page-loader-sun" cx="23" cy="24" r="5" />
      </svg>
    </div>
  );
}

/** Lifts the index.html splash once the first route has actually rendered. */
function SplashDone() {
  useEffect(() => {
    (window as Window & { __cwSplashDone?: () => void }).__cwSplashDone?.();
    installAmbientMotion();
    restoreRecoveredScroll();
    try {
      const raw = sessionStorage.getItem('cw-chunk-reload');
      if (raw) logProductEvent('stale_chunk_recovered', { area: (location.pathname.split('/')[1] || 'home').slice(0, 32) });
    } catch { /* storage blocked */ }
  }, []);
  return null;
}

/**
 * When a deploy has landed since this tab opened, the next page change loads
 * the new build for real instead of in-app, so the tab never asks for a file
 * the deploy replaced. The URL is already the new page, so a reload lands there.
 */
function BuildSwap() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!isUpdateReady()) return;
    try { sessionStorage.setItem('cw-splash', '1'); } catch { /* ignore */ }
    window.location.reload();
  }, [pathname]);
  return null;
}

/** Page-level boundary: keyed on the route, so Back or a link clears a crashed page. */
function RouteBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

function DeferredSiteTools() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // The prerendered HTML already carries the first page's tags, and SeoManager pulls in
  // the whole listing catalogue (~210 KB). So it waits for the page to load and go
  // idle, or for the first in-app navigation, whichever comes first. The homepage
  // needs it only once someone navigates away.
  const needsSeo = useRef(false);
  const firstPath = useRef(pathname);
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (firstPath.current === '/') return;
    let cancelled = false;
    const go = () => { if (!cancelled) setIdle(true); };
    const whenIdle = () => (typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(go, { timeout: 2000 }) : window.setTimeout(go, 500));
    if (document.readyState === 'complete') whenIdle();
    else window.addEventListener('load', whenIdle, { once: true });
    return () => { cancelled = true; window.removeEventListener('load', whenIdle); };
  }, []);
  if (pathname !== firstPath.current || (idle && pathname !== '/')) needsSeo.current = true;
  return (
    <>
      <Suspense fallback={null}>{needsSeo.current && <SeoManager />}</Suspense>
      <Suspense fallback={null}>{user && <AccountCompanion />}</Suspense>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <RedirectHandler />
      <PageTracker />
      <SearchClickTracker />
      <DeferredSiteTools />
      <BuildSwap />
      <RouteBoundary>
      <Suspense fallback={<PageLoader />}>
        <SplashDone />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/submit" element={<SubmitDiscoveryPage />} />
          <Route path="/organization/:id" element={<OrganizationPage />} />
          <Route path="/claim" element={<ClaimFinderPage />} />
          <Route path="/claim/:id" element={<ClaimListingPage />} />
          <Route path="/organizer/:id" element={<MarketHQPage />} />
          <Route path="/apply/:id" element={<VendorApplyPage />} />
          <Route path="/vendor" element={<VendorDeskPage />} />
          <Route path="/for-markets" element={<ForMarketsPage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/events" element={<DiscoveryPage />} />
          <Route path="/events/:slug" element={<DiscoveryPage />} />
          <Route path="/markets" element={<DiscoveryPage />} />
          <Route path="/markets/:slug" element={<DiscoveryPage />} />
          <Route path="/local" element={<DiscoveryPage />} />
          <Route path="/local/:slug" element={<DiscoveryPage />} />
          <Route path="/guides" element={<DiscoveryPage />} />
          <Route path="/guides/:slug" element={<DiscoveryPage />} />
          <Route path="/neighbourhoods" element={<DiscoveryPage />} />
          <Route path="/neighbourhoods/:slug" element={<DiscoveryPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/users" element={<AdminUserListPage />} />
          <Route path="/admin/incidents" element={<AdminIncidentListPage />} />
          <Route path="/coverage" element={<CoveragePage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/partners" element={<PartnersPage />} />
          <Route path="/network" element={<NetworkPage />} />
          <Route path="/give" element={<GivePage />} />
          <Route path="/date-night" element={<DateNightPage />} />
          <Route path="/getaways" element={<GetawaysPage />} />
          <Route path="/highways" element={<HighwaysPage />} />
          <Route path="/highways/:route" element={<HighwaysPage />} />
          <Route path="/gift-guide" element={<GiftGuidePage />} />
          <Route path="/best" element={<BestOfPage />} />
          <Route path="/best/:slug" element={<BestOfPage />} />
          {/* CalgaryWatch Picks: how vetting works, and the one-question review a follow-up email links to. */}
          <Route path="/picks" element={<PicksPage />} />
          <Route path="/picks/:service" element={<PickDeskPage />} />
          <Route path="/review" element={<PickReviewPage />} />
          <Route path="/spotlight/:slug" element={<SpotlightPage />} />
          <Route path="/feature/:slug" element={<FeaturePage />} />
          <Route path="/advice/:slug" element={<ColumnPage />} />
          <Route path="/safety" element={<SafetyPage />} />
          <Route path="/safety/:slug" element={<SafetyPage />} />
          {/* Event interests, "I'm going", badges and the Thursday picks email. */}
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/ads-webinar" element={<AdsWebinarPage />} />
          <Route path="/ads-webinar/live" element={<AdsWebinarLivePage />} />
          {/* Reached from a link in the weekly digest, always signed out. */}
          <Route path="/unsubscribe" element={<UnsubscribePage />} />
          <Route path="/calgary-neighbourhood-watch" element={<NeighbourhoodWatchGuidePage />} />
          <Route path="/airdrie-crime-map" element={<AirdrieCrimeMapPage />} />
          <Route path="/check-your-community" element={<CheckYourCommunityPage />} />
          <Route path="/check-your-community/:slug" element={<CheckYourCommunityPage />} />
          {/* Redirect unknown paths to landing page */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      </RouteBoundary>
    </BrowserRouter>
  );
}
