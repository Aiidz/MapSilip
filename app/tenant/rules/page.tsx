import { DormGuide } from '../../components/DormGuide';
import { PageHeader } from '../../components/ui';
import { readDormRules } from '../../lib/backend/dorm-rules';

export default async function TenantRulesPage() {
  const { rules, available } = await readDormRules();
  return <>
    <PageHeader title="Rules & Regulations" description="A quick guide to life at Mathea’s Dormitory." />
    {!available && <p role="status">The published guide is temporarily unavailable. Showing the standard guide.</p>}
    <DormGuide rules={rules} />
  </>;
}
