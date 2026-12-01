import { VisitorsWorkspace } from '../../components/VisitorsWorkspace';

export default async function TenantVisitorsPage({ searchParams }: { searchParams: Promise<{ visit?: string }> }) {
  const { visit } = await searchParams;
  return <VisitorsWorkspace tenant visitId={typeof visit === 'string' ? visit : undefined} />;
}
