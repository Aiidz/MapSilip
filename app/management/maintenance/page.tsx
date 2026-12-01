import { CaretakerMaintenance } from '../../caretaker/CaretakerPages';

export default async function ManagementMaintenancePage({ searchParams }: { searchParams: Promise<{ roomId?: string | string[]; view?: string }> }) {
  const { roomId, view } = await searchParams;
  return <CaretakerMaintenance management initialList={view === 'list'} initialRoomId={Array.isArray(roomId) ? roomId[0] : roomId} />;
}
