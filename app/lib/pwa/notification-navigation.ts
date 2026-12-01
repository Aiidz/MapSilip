const noticeId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function noticeContinuation(value: unknown) {
  return typeof value === 'string' && noticeId.test(value) ? `/notifications/open?id=${value}` : null;
}
const allowed: Record<'owner' | 'caretaker' | 'tenant', readonly string[]> = {
  owner: ['/management/storage', '/management', '/management/tenants', '/management/rooms', '/management/maintenance', '/management/payments', '/management/visitors', '/management/concerns', '/management/notifications'],
  caretaker: ['/caretaker', '/caretaker/maintenance', '/caretaker/notifications'],
  tenant: ['/tenant', '/tenant/details', '/tenant/maintenance', '/tenant/payments', '/tenant/visitors', '/tenant/concerns', '/tenant/notifications'],
};
export function safeNoticeDestination(value: unknown, role: keyof typeof allowed) {
  if (typeof value !== 'string') return null;
  if (role === 'owner' && value === '/management/rooms?visitors=1') return value;
  const visitId = value.startsWith('/tenant/visitors?visit=') ? value.slice('/tenant/visitors?visit='.length) : '';
  if (role === 'tenant' && noticeId.test(visitId)) return value;
  return allowed[role].includes(value) ? value : null;
}
