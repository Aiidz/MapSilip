import 'server-only';
import { createSupabaseServerClient } from '../supabase/server';
import { defaultRules, type DormRules } from '../dorm-rules';

export async function readDormRules() {
  const client = await createSupabaseServerClient();
  const { data, error } = await client.rpc('mapsilip_read_dorm_rules');
  return error ? { rules: defaultRules, available: false } : { rules: data as DormRules, available: true };
}
