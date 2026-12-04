import { addDays, parseISODate, toISODate } from './dates.js';

// Daily totals of one activity type, keyed "userId|YYYY-MM-DD".
export function buildTotals(activities, type) {
  const totals = new Map();
  for (const a of activities) {
    if (a.type !== type) continue;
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

export function firstDate(activities, type) {
  let first = null;
  for (const a of activities) if (a.type === type && (!first || a.localDate < first)) first = a.localDate;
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

export function sumAll(activities, userId, type) {
  return activities.reduce((s, a) => (a.userId === userId && a.type === type ? s + a.amount : s), 0);
}

// ---------------------------------------------------------------------------
// Personal bests. `counts` decides which rows can set the record.
// ---------------------------------------------------------------------------

// The row holding someone's record, ignoring `excludeId` if given.
export function personalBest(activities, userId, counts, excludeId = null) {
  let best = null;
  for (const a of activities) {
    if (a.userId !== userId || a.id === excludeId || a.pending || !counts(a)) continue;
    if (!best || a.amount > best.amount) best = a;
  }
  return best;
}

// Did this row beat everything that came before it? A first ever entry counts.
export function setsNewRecord(activities, row, counts) {
  const previous = personalBest(
    activities.filter((a) => a.createdAt < row.createdAt),
    row.userId,
    counts,
    row.id,
  );
  return { isRecord: !previous || row.amount > previous.amount, previous };
}

// Everyone's qualifying rows, newest first, each marked with whether it was a
// record at the time it was set.
export function attemptsWithRecords(activities, counts) {
  const best = new Map();
  const marked = activities
    .filter((a) => counts(a) && !a.pending)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((a) => {
      const before = best.get(a.userId);
      const isRecord = before == null || a.amount > before;
      if (isRecord) best.set(a.userId, a.amount);
      return { ...a, isRecord, previous: before ?? null };
    });
  return marked.reverse();
}
