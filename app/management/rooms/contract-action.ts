'use server';

import { requireStaffPortalAccess } from '../../lib/backend/server';
import { createSupabaseServerClient } from '../../lib/supabase/server';

export async function linkMissingTenantContract(assignmentId: string, attachmentId: string) {
  await requireStaffPortalAccess('owner');
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  if (!uuid.test(assignmentId) || !uuid.test(attachmentId)) return 'Invalid contract or room assignment.';

  const client = await createSupabaseServerClient();
  const { error } = await client.rpc('mapsilip_link_missing_tenant_contract', {
    p_assignment: assignmentId,
    p_attachment: attachmentId,
  });
  if (error?.code === '23505') return 'A contract is already linked. Refresh the tenant details.';
  return error ? 'Could not link this contract. Check the active assignment and try again.' : null;
}
