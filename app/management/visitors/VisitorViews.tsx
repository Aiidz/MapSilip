'use client';

import { useWorkspaceView } from '../../components/useWorkspaceView';
import { ManagementBuildingMap } from '../../components/ManagementBuildingMap';
import { VisitorsWorkspace } from '../../components/VisitorsWorkspace';
import { PageHeader } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { VisitorSummary } from '../../components/VisitorSummary';

export function VisitorViews({ initialRegister, visit }: { initialRegister: boolean; visit?: string }) {
  const [view, setView] = useWorkspaceView<'map' | 'list'>(initialRegister ? 'list' : 'map', 'map', 'visit');
  const register = view === 'list';
  return <div className="visitor-management">
    <PageHeader title="Visitors" />
    <VisitorSummary />
    <div className="room-tabs visitor-navigation" role="group" aria-label="Visitor views">
      <button type="button" className={register ? '' : 'is-active'} aria-pressed={!register} onClick={() => setView('map')}><Icon name="map" />Visitor map</button>
      <button type="button" className={register ? 'is-active' : ''} aria-pressed={register} onClick={() => setView('list')}><Icon name="calendar" />Visitor register</button>
    </div>
    {register ? <VisitorsWorkspace embedded visitId={typeof window === 'undefined' ? visit : new URLSearchParams(window.location.search).get('visit') ?? undefined} /> : <ManagementBuildingMap mode="visitors" />}
  </div>;
}
