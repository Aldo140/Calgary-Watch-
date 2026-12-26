import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/src/firebase';
import { HIGHWAYS_COLLECTION, HIGHWAYS_DOC_ID, HIGHWAYS_REFRESH_MS, type HighwaysSnapshot } from '@/src/lib/highways';

export type HighwaysState =
  | { status: 'loading' }
  | { status: 'ready'; snapshot: HighwaysSnapshot }
  | { status: 'unavailable' };

/**
 * The highway snapshot published about every 15 minutes (.github/workflows/ingest-highways.yml) by scripts/ingest/highways.ts
 * (live_data/highways, public read). One small document for every visitor; the
 * browser never calls 511 Alberta.
 */
export function useHighways(enabled = true): HighwaysState {
  const [state, setState] = useState<HighwaysState>({ status: 'loading' });

  useEffect(() => {
    if (!enabled) return;
    if (!db) { setState({ status: 'unavailable' }); return; }
    const database = db;
    let cancelled = false;
    const load = async () => {
      try {
        const snap = await getDoc(doc(database, HIGHWAYS_COLLECTION, HIGHWAYS_DOC_ID));
        if (cancelled) return;
        const d = snap.data() as Partial<HighwaysSnapshot> | undefined;
        if (!d || !d.corridors || typeof d.updatedAt !== 'number') { setState({ status: 'unavailable' }); return; }
        setState({ status: 'ready', snapshot: { status: d.status ?? 'ok', updatedAt: d.updatedAt, source: d.source ?? '511 Alberta', corridors: d.corridors } });
      } catch (error) {
        console.warn('[CalgaryWatch] Highway conditions unavailable:', error);
        // Keep what's already shown; only the first failed read says unavailable.
        if (!cancelled) setState(s => (s.status === 'loading' ? { status: 'unavailable' } : s));
      }
    };
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, HIGHWAYS_REFRESH_MS);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [enabled]);

  return state;
}
