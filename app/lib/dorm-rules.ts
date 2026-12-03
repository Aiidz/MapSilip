export const visitDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const contactLabels = ['Police Station', 'Fire Station', 'Barangay Hall'] as const;

export const ruleTopics = [
  { id: 'visitors', title: 'Hosting visitors', icon: 'calendar', href: '/tenant/visitors', action: 'Open Visitors',
    items: ['Add every visitor’s full name to one request and enter the purpose of the visit.', 'Choose a future arrival and a departure within visiting hours.', 'Cancel if plans change. Use Visitor has left to confirm checkout.'] },
  { id: 'rent', title: 'Rent and payments', icon: 'wallet', href: '/tenant/payments', action: 'Open Payments',
    items: ['Check your amount due and due date before paying.', 'Cover earlier unpaid months before paying ahead, or include them in the same submission.', 'For GCash, submit the reference number and receipt. For cash, submit after handing over the payment.', 'Check Payment History for the review result.'] },
  { id: 'maintenance', title: 'Maintenance', icon: 'wrench', href: '/tenant/maintenance', action: 'Open Maintenance',
    items: ['Describe what needs repair and where it is.', 'Track updates on the original request. For unanswered requests, use Request follow-up when available. You can send another after 24 hours.'] },
  { id: 'concerns', title: 'Concerns and suggestions', icon: 'users', href: '/tenant/concerns', action: 'Open Concerns & Suggestions',
    items: ['Use this section for feedback and issues that do not require a repair.', 'Check the original submission for a reply. If it stays unanswered, use Request follow-up when available.'] },
  { id: 'contract', title: 'Contract and renewal', icon: 'fileSearch', href: '/tenant/details', action: 'Open My Details',
    items: ['Check your rental contract and end date in My Details.', 'Use Request renewal when available and check back for the owner’s decision.'] },
] as const;

export type VisitPolicy = { opens: string; closes: string; days: number[]; closed: string[] };
export type DormRules = VisitPolicy & { notes: Record<string, string>; contacts: Record<string, string>;
  owner: { name: string; phone: string } | null };

export const postedOwnerContact = { name: 'Mateo', phone: '09954197694', landline: '(046) 4432073' };

export const defaultRules: DormRules = {
  opens: '09:00', closes: '22:00', days: [1, 2, 3, 4, 5, 6, 7], closed: [], notes: {},
  contacts: { 'Police Station': '4151217', 'Fire Station': '4604827', 'Barangay Hall': '09971997113' },
  owner: null,
};

export function isVisitDay(date: string, policy: VisitPolicy) {
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
  return policy.days.includes(weekday === 0 ? 7 : weekday) && !policy.closed.includes(date);
}

export function timeMinutes(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

export function dialNumber(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? (trimmed.startsWith('+') ? '+' : '') + digits : '';
}
