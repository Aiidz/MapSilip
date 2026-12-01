'use client';

import dynamic from 'next/dynamic';
import { createContext, useContext, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MapLoading } from './MapLoading';

const BuildingMapWorkspace = dynamic(() => import('./BuildingMapWorkspace').then(module => module.BuildingMapWorkspace), {
  loading: () => <MapLoading />,
});

type MapProps = Omit<ComponentProps<typeof BuildingMapWorkspace>, 'role' | 'visible'>;
type AttachMap = (slot: HTMLDivElement, props: MapProps) => void;
type DetachMap = (slot: HTMLDivElement) => void;
const MapContext = createContext<{ attach: AttachMap; detach: DetachMap } | null>(null);

export function ManagementBuildingMapProvider({ active, children }: { active: boolean; children: ReactNode }) {
  const [placement, setPlacement] = useState<{ host: HTMLDivElement; slot: HTMLDivElement | null; props: MapProps }>();
  const hostRef = useRef<HTMLDivElement | null>(null);

  const [registry] = useState(() => ({
    attach(slot: HTMLDivElement, props: MapProps) {
      // Keeping the portal target stable keeps the interactive map mounted as routes change.
      const host = hostRef.current ??= document.createElement('div');
      if (host.parentElement !== slot) slot.appendChild(host);
      setPlacement({ host, slot, props });
    },
    detach(slot: HTMLDivElement) {
      setPlacement(current => current?.slot === slot ? { ...current, slot: null } : current);
    },
  }));

  return <MapContext.Provider value={registry}>
    {children}
    {active && placement && createPortal(
      <BuildingMapWorkspace {...placement.props} role="owner" visible={placement.slot !== null} />,
      placement.host,
    )}
  </MapContext.Provider>;
}

export function ManagementBuildingMap(props: MapProps) {
  const registry = useContext(MapContext);
  const slotRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const slot = slotRef.current;
    if (slot) registry?.attach(slot, props);
  });
  useLayoutEffect(() => {
    const slot = slotRef.current;
    return () => { if (slot) registry?.detach(slot); };
  }, [registry]);

  return registry ? <div ref={slotRef} /> : <BuildingMapWorkspace {...props} role="owner" />;
}
