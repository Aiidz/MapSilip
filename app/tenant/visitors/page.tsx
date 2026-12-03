import { VisitorsWorkspace } from '../../components/VisitorsWorkspace';

import { readDormRules } from '../../lib/backend/dorm-rules';

export default async function TenantVisitorsPage({ searchParams }: { searchParams: Promise<{ visit?: string; plan?: string }> }) {
  const [{ visit, plan }, { rules }] = await Promise.all([searchParams, readDormRules()]);
  return <VisitorsWorkspace tenant planOnLoad={plan === '1'} policy={{ opens: rules.opens, closes: rules.closes, days: rules.days, closed: rules.closed }} visitId={typeof visit === 'string' ? visit : undefined} />;
}
