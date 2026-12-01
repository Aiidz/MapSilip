'use client';

import { useState } from 'react';

export function useWorkspaceView<T extends string>(initial: T, map: T, ...detailKeys: string[]) {
  const [view, updateView] = useState(initial);

  function setView(next: T) {
    if (next === view) return;
    const content = document.querySelector<HTMLElement>('.portal-page-content');
    const main = content?.closest('main');
    if (content && main) {
      // A shorter loading panel must still leave room for the current scroll offset.
      content.style.minHeight = main.scrollTop > 0
        ? Math.min(content.offsetHeight, main.scrollTop + main.clientHeight) + 'px' : '';
    }
    const url = new URL(window.location.href);
    if (next === map) {
      url.searchParams.delete('view');
      for (const key of detailKeys) url.searchParams.delete(key);
    } else {
      url.searchParams.set('view', next);
    }
    window.history.replaceState(null, '', url);
    updateView(next);
  }

  return [view, setView] as const;
}
