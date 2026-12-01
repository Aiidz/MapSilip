import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/app/lib/supabase/server';
import { verifyAuthSession } from '@/app/lib/backend/identity';
import { BackendError, publicBackendError } from '@/app/lib/backend/security';
import { tenantDashboardDetails } from '@/app/lib/tenant-dashboard.mjs';
import { parseExpenseSummary } from '@/app/lib/owner-expense-summary';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const client = await createSupabaseServerClient();
    const { identity } = await verifyAuthSession(client.auth);
    const { data, error } = await client.rpc('mapsilip_dashboard');
    if (error?.code === '42501') throw new BackendError('forbidden');
    if (error || !data) throw new BackendError('unavailable');
    let responseData = data;
    if ('next_invoice' in data) {
      const [profileResult, invoiceResult, assignmentResult] = await Promise.all([
        client.from('tenant_profiles').select('display_name').eq('user_id', identity.userId).maybeSingle(),
        client.rpc('mapsilip_next_rent_invoice'),
        client.from('room_assignments').select('contract_monthly_rent,rooms(room_number,monthly_rent)')
          .eq('tenant_id', identity.userId).is('ended_on', null).maybeSingle(),
      ]);
      if (profileResult.error || invoiceResult.error || assignmentResult.error) throw new BackendError('unavailable');
      const profile = profileResult.data;
      const nextInvoice = invoiceResult.data;
      const assignment = assignmentResult.data;
      const room = assignment?.rooms as { room_number?: string; monthly_rent?: number | null } | { room_number?: string; monthly_rent?: number | null }[] | null | undefined;
      responseData = tenantDashboardDetails({ ...data, display_name: profile?.display_name ?? null, next_invoice: nextInvoice }, {
        roomNumber: Array.isArray(room) ? room[0]?.room_number : room?.room_number,
        monthlyRent: assignment?.contract_monthly_rent ?? (Array.isArray(room) ? room[0]?.monthly_rent : room?.monthly_rent),
      });
    }
    if (Array.isArray(data.income_by_currency)) {
      const [{ data: overview, error: overviewError }, expenses] = await Promise.all([
        client.rpc('mapsilip_payment_status_summary'),
        client.rpc('mapsilip_expense_summary'),
      ]);
      if (overviewError || !overview) throw new BackendError('unavailable');
      return NextResponse.json({ ...data, payment_overview: overview, expense_overview: parseExpenseSummary(expenses.data) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json(responseData, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const safe = publicBackendError(error);
    return NextResponse.json({ error: safe.code, message: safe.message }, { status: safe.status });
  }
}
