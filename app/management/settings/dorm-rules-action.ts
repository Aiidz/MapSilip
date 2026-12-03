'use server';

import { revalidatePath } from 'next/cache';
import { contactLabels, dialNumber, ruleTopics } from '../../lib/dorm-rules';
import { requireStaffPortalAccess } from '../../lib/backend/server';
import { createSupabaseServerClient } from '../../lib/supabase/server';

export async function saveDormRules(form: FormData): Promise<string> {
  await requireStaffPortalAccess('owner');
  const field = (name: string) => String(form.get(name) ?? '').trim();
  const opens = field('opens');
  const closes = field('closes');
  const days = [...new Set(form.getAll('day').map(Number))];
  const closed = [...new Set(field('closed').split(/[\s,]+/).filter(Boolean))].sort();
  const notes = Object.fromEntries(ruleTopics.map(({ id }) => [id, field(id)]));
  const contacts = Object.fromEntries(contactLabels.map(label => [label, field(label)]));
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!timePattern.test(opens) || !timePattern.test(closes) || opens >= closes ||
    !days.length || days.some(day => !Number.isInteger(day) || day < 1 || day > 7)) {
    return 'Choose at least one visiting day and a closing time after opening.';
  }
  if (closed.length > 366 || closed.some(date => {
    const parsed = new Date(date + 'T00:00:00Z');
    return !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date || date < '0001-01-01';
  })) return 'Enter valid closure dates in YYYY-MM-DD format.';
  if (Object.values(notes).some(note => note.length > 500)) return 'Keep each house note under 500 characters.';
  if (Object.values(contacts).some(phone => phone && (phone.length > 30 || !/^[+()\d\s-]+$/.test(phone) || !dialNumber(phone)))) {
    return 'Use a complete phone number for each emergency contact.';
  }

  const client = await createSupabaseServerClient();
  const { error } = await client.rpc('mapsilip_save_dorm_rules', {
    p_opens: opens, p_closes: closes, p_days: days, p_closed: closed, p_notes: notes, p_contacts: contacts,
  });
  if (error?.code === 'P0001') return 'An upcoming visit falls outside the new schedule. Review the visitor register before publishing.';
  if (error) return 'The guide could not be published. Try again.';
  revalidatePath('/tenant/rules');
  revalidatePath('/tenant/visitors');
  revalidatePath('/management/settings');
  return 'Published. Tenants can now see the updated guide.';
}
