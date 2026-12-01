export const expensePeriods = {
  all: 'All time',
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

const isoDate = date => date.toISOString().slice(0, 10);

export function isExpensePeriodDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value < '2000-01-01' || value >= '9999-01-01') return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && isoDate(date) === value;
}

/** Input is a Manila calendar date. UTC arithmetic keeps boundaries independent of the host time zone. */
export function expensePeriodRange(period, anchor) {
  if (period === 'all') return null;
  const date = new Date(anchor + 'T00:00:00Z');
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  if (period === 'weekly') {
    const monday = day - (date.getUTCDay() + 6) % 7;
    const weekDay = offset => isoDate(new Date(Date.UTC(year, month, monday + offset)));
    return { start: weekDay(0), end: weekDay(7), previous: weekDay(-7), lastDay: weekDay(6) };
  }

  const months = period === 'yearly' ? 12 : period === 'quarterly' ? 3 : 1;
  const firstMonth = Math.floor(month / months) * months;
  const boundary = (offset, dayOfMonth = 1) => isoDate(new Date(Date.UTC(year, firstMonth + offset, dayOfMonth)));
  return { start: boundary(0), end: boundary(months), previous: boundary(-months), lastDay: boundary(months, 0) };
}
