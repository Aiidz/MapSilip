import { CaretakerMaintenance } from '../CaretakerPages';

export default async function CaretakerMaintenancePage({ searchParams }: { searchParams: Promise<{ roomId?: string | string[]; view?: string }> }) {
  const { roomId, view } = await searchParams;
  return <CaretakerMaintenance initialList={view === 'list'} initialRoomId={Array.isArray(roomId) ? roomId[0] : roomId} />;
}
