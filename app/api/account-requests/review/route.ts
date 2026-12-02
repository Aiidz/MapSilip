import { contractEndDate } from '@/app/lib/contract-dates.mjs';
import { manilaToday } from '@/app/lib/room-context.mjs';
import { recordAttachmentLinkFailure } from '@/app/lib/storage/link-failure';
import { NextResponse, type NextRequest } from 'next/server';
import { assertRequestOrigin } from '@/app/lib/backend/auth/dependencies';
import { requireStaffAccess } from '@/app/lib/backend/server';
import { createSupabaseServerClient } from '@/app/lib/supabase/server';
import { BackendError, publicBackendError } from '@/app/lib/backend/security';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    assertRequestOrigin(request);
    await requireStaffAccess('tenant.application.approve');
    const body = await request.json();
    const { id, decision, room_id, started_on, note, contract_attachment_id, contract_end_on } = body;

    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) || !['approved', 'rejected'].includes(decision)) {
      throw new BackendError('invalid_input');
    }

    if (decision === 'approved') {
      if (typeof room_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(room_id)) {
        throw new BackendError('invalid_input');
      }
      if (started_on !== undefined && started_on !== null && (typeof started_on !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(started_on))) {
        throw new BackendError('invalid_input');
      }
    }
    if (decision === 'rejected' && note !== undefined && note !== null &&
        (typeof note !== 'string' || !note.trim() || note.trim().length > 500)) {
      throw new BackendError('invalid_input');
    }

    if (contract_attachment_id != null && (typeof contract_attachment_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(contract_attachment_id))) throw new BackendError('invalid_input');
    if (decision === 'approved' && !contract_attachment_id) throw new BackendError('invalid_input');
    const startDate = decision === 'approved' ? (started_on ?? manilaToday()) : null;
    const endDate = decision === 'approved' ? contractEndDate(startDate, contract_end_on) : null;
    if (decision === 'approved' && !endDate) throw new BackendError('invalid_input');
    if (decision === 'rejected' && (typeof note !== 'string' || !note.trim())) throw new BackendError('invalid_input');
    const client = await createSupabaseServerClient();
    const { error, data } = await client.rpc('mapsilip_review_account_contract', {
      p_id: id,
      p_decision: decision,
      p_room_id: decision === 'approved' ? room_id : null,
      p_started_on: startDate,
      p_note: typeof note === 'string' ? note.trim() : null,
      p_contract_id: contract_attachment_id ?? null,
      p_contract_end_on: endDate,
    });

    if (error || data?.state !== decision) {
      await recordAttachmentLinkFailure(client, contract_attachment_id);
      throw new BackendError('invalid_input');
    }

    const validRoom = typeof data?.room_id === 'string' && /^[0-9a-f-]{36}$/i.test(data.room_id) &&
      typeof data?.room_number === 'string' && data.room_number.trim().length > 0;

    return NextResponse.json({
      state: decision,
      message: decision === 'approved'
        ? validRoom
          ? `Tenant account approved and assigned to Room ${data.room_number}.`
          : 'Account decision is saved. Room assignment needs review.'
        : 'Tenant account request rejected.',
      room_number: data?.room_number ?? null,
    }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const safe = publicBackendError(error);
    return NextResponse.json({ error: safe.code, message: safe.message }, { status: safe.status });
  }
}
