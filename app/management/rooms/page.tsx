import { RoomManagementWorkspace } from '../../components/RoomManagementWorkspace';

export default async function ManagementRoomsPage({ searchParams }: { searchParams: Promise<{ view?: string; room?: string; tenant?: string }> }) {
  const { view, room, tenant } = await searchParams;
  const showTenants = view === 'tenants' || (view !== 'map' && Boolean(tenant));
  return <RoomManagementWorkspace key={`${view ?? ''}:${room ?? ''}:${tenant ?? ''}`}
    initialView={showTenants ? 'tenants' : 'map'} initialTenantId={showTenants ? tenant : undefined}
    initialMapRoomId={showTenants ? undefined : room} initialMapTenantId={showTenants ? undefined : tenant} />;
}
