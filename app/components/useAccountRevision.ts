'use client';

import { useEffect, useState } from 'react';
import { foregroundNotificationReceivedEvent } from '../lib/pwa/foreground';

/** Coalesce a burst of account notifications into one background data refresh. */
export function useAccountRevision() {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let timer: number | undefined;
    function received() {
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        setRevision(value => value + 1);
      }, 100);
    }
    window.addEventListener(foregroundNotificationReceivedEvent, received);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(foregroundNotificationReceivedEvent, received);
    };
  }, []);
  return revision;
}
