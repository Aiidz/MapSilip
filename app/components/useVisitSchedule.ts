'use client';

import { useAccountRevision } from './useAccountRevision';
import { useEffect, useState } from 'react';
import { manilaToday } from '../lib/room-context.mjs';
import type { Visit } from '../lib/visit-schedule';

// Re-evaluate time labels locally. Reading the clock never sends a network request.
export function useVisitClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return now;
}

export function useVisitSchedule(enabled: boolean) {
  const accountRevision = useAccountRevision();
  const now = useVisitClock();
  const [pickedDay, setDay] = useState('');
  const day = pickedDay || manilaToday(new Date(now));
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; visits: Visit[]; failed: boolean } | null>(null);
  const key = `${day}/${revision}`;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function read() {
      const visits: Visit[] = [];
      try {
        for (let page = 1; ; page++) {
          const params = new URLSearchParams({ resource: 'visits', register: '1', mapDay: day, pageSize: '100', page: String(page) });
          const response = await fetch(`/api/operations?${params}`, { signal: controller.signal, cache: 'no-store' });
          if (!response.ok) throw new Error();
          const { rows, count } = await response.json() as { rows: Visit[]; count: number };
          visits.push(...rows);
          if (!rows.length || visits.length >= count) break;
        }
        visits.sort((a, b) => (a.arrival_time ?? '24').localeCompare(b.arrival_time ?? '24') || a.visitor_name.localeCompare(b.visitor_name));
        if (!controller.signal.aborted) setResult({ key, visits, failed: false });
      } catch {
        if (!controller.signal.aborted) setResult({ key, visits: [], failed: true });
      }
    }
    void read();
    return () => controller.abort();
  }, [enabled, day, key, accountRevision]);

  return { day, setDay, now, visits: result?.key === key ? result.visits : [], loading: result?.key !== key,
    failed: result?.key === key && result.failed, retry: () => setRevision(value => value + 1) };
}
