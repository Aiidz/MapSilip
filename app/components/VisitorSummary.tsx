'use client';

import { useAccountRevision } from './useAccountRevision';
import { useEffect, useState } from 'react';
import { manilaToday } from '../lib/room-context.mjs';
import { useVisitClock } from './useVisitSchedule';

const cards = [
  ['Total Visits', 'All recorded visits'],
  ['Scheduled Today', 'Visits on today’s Manila schedule'],
  ['Upcoming Visits', 'Visits scheduled after today'],
  ['Cancelled Visits', 'Visits marked as cancelled'],
];

export function VisitorSummary() {
  const revision = useAccountRevision();
  const today = manilaToday(new Date(useVisitClock()));
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ day: string; counts: number[] | null }>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const filters = ['', `&mapDay=${today}`, '&visitPeriod=Upcoming', '&visitPeriod=Cancelled'];
        const counts = await Promise.all(filters.map(async filter => {
          const response = await fetch(`/api/operations?resource=visits&pageSize=1${filter}`, {
            cache: 'no-store', signal: controller.signal,
          });
          if (!response.ok) throw new Error('Visit count unavailable');
          const { count } = await response.json() as { count: number };
          return count;
        }));
        counts[2] = Math.max(0, counts[2] - counts[1]);
        if (!controller.signal.aborted) setResult({ day: today, counts });
      } catch {
        if (!controller.signal.aborted) setResult({ day: today, counts: null });
      }
    }
    void load();
    return () => controller.abort();
  }, [today, attempt, revision]);

  const counts = result?.day === today ? result.counts : undefined;
  return <>
    <section className="room-summary" aria-label="Visitor summary">
      {cards.map(([title, description], index) => (
        <article className={`room-summary__card${index === 0 ? ' room-summary__card--highlight' : ''}`} key={title}>
          <span className="room-summary__title">{title}</span>
          <strong>{counts?.[index] ?? '—'}</strong>
          <small>{description}</small>
        </article>
      ))}
    </section>
    {counts === null && <p role="status">Visit counts are unavailable. <button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></p>}
  </>;
}
