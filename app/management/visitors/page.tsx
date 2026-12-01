import { VisitorViews } from './VisitorViews';

export default async function ManagementVisitorsPage({ searchParams }: {
  searchParams: Promise<{ view?: string; visit?: string }>;
}) {
  const { view, visit } = await searchParams;
  return <VisitorViews initialRegister={view === 'list' || Boolean(visit)} visit={visit} />;
}
