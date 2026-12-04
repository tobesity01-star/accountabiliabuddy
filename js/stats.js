import { addDays, parseISODate, toISODate } from './dates.js';

// Daily totals keyed "userId|YYYY-MM-DD".
export function buildTotals(activities) {
  const totals = new Map();
  for (const a of activities) {
    const key = `${a.userId}|${a.localDate}`;
    totals.set(key, (totals.get(key) ?? 0) + a.amount);
  }
  return totals;
}

export function totalFor(totals, userId, date) {
  return totals.get(`${userId}|${date}`) ?? 0;
}

// A streak survives until the day is over: if today isn't done yet, count
// back from yesterday instead.
export function currentStreak(hit, todayISO) {
  let day = hit(todayISO) ? todayISO : addDays(todayISO, -1);
  let n = 0;
  while (hit(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(hit, firstISO, todayISO) {
  if (!firstISO) return 0;
  let best = 0;
  let run = 0;
  for (let day = firstISO; day <= todayISO; day = addDays(day, 1)) {
    run = hit(day) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export function firstDate(activities) {
  let first = null;
  for (const a of activities) if (!first || a.localDate < first) first = a.localDate;
  return first;
}

export function startOfWeek(iso) {
  const d = parseISODate(iso);
  const mondayOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - mondayOffset);
  return toISODate(d);
}

export function sumBetween(totals, userId, fromISO, toISO) {
  let sum = 0;
  for (let day = fromISO; day <= toISO; day = addDays(day, 1)) sum += totalFor(totals, userId, day);
  return sum;
}

export function sumAll(activities, userId) {
  return activities.reduce((s, a) => (a.userId === userId ? s + a.amount : s), 0);
}
