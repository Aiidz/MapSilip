import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createSupabaseServerClient } from '../supabase/server';
import { verifyAuthSession } from './identity';
import { authorizeTenantProfile } from './tenant-access';
import { BackendError } from './security';

// Request-scoped only: layouts verify access without loading room/billing data
// needed by the details page. Never share an identity between requests.
export const getTenantAccess = cache(async function getTenantAccess() {
  const client = await createSupabaseServerClient();
  const session = await verifyAuthSession(client.auth);
  const identity = session.identity;
  const { data, error } = await client.from('tenant_profiles')
    .select('user_id, tenant_reference, display_name, gender, phone, emergency_contact, status').eq('user_id', identity.userId).maybeSingle();
  if (error) throw new BackendError('unavailable');
  if (!data) throw new BackendError('forbidden');
  authorizeTenantProfile(identity, data);
  if (data.status !== 'active') throw new BackendError('forbidden');
  return { client, session, identity, data };
});

export const getTenantProfile = cache(async function getTenantProfile() {
  const { client, session, identity, data } = await getTenantAccess();
  const [assignment, invoice] = await Promise.all([
    client.from('room_assignments').select('room_id,started_on,contract_attachment_id,contract_end_on,contract_monthly_rent,rooms(room_number,monthly_rent)')
      .eq('tenant_id', identity.userId).is('ended_on', null).maybeSingle(),
    client.from('invoices').select('coverage_start,coverage_end,amount,currency,due_on')
      .eq('tenant_id', identity.userId).order('due_on', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (assignment.error || invoice.error) throw new BackendError('unavailable');
  const room = assignment.data?.rooms as { room_number?: string; monthly_rent?: number | null } | { room_number?: string; monthly_rent?: number | null }[] | null | undefined;
  return Object.freeze({ tenantReference: data.tenant_reference, displayName: data.display_name, email: session.email,
    gender: data.gender, phone: data.phone, emergencyContact: data.emergency_contact,
    roomNumber: Array.isArray(room) ? room[0]?.room_number : room?.room_number,
    startedOn: assignment.data?.started_on,
    contractAttachmentId: assignment.data?.contract_attachment_id,
    contractEndOn: assignment.data?.contract_end_on,
    monthlyRent: assignment.data?.contract_monthly_rent ?? (Array.isArray(room) ? room[0]?.monthly_rent : room?.monthly_rent),
    invoice: invoice.data });
});

export async function requireTenantAccess() {
  try { return await getTenantAccess(); }
  catch (error) {
    if (error instanceof BackendError && ['unauthenticated', 'forbidden'].includes(error.code)) redirect('/login');
    throw error;
  }
}
