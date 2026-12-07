// The weekly PB attempt: one max set for each daily activity with a pbDay
// (pull-ups on Monday, chin-ups on Tuesday). A week runs Monday to Sunday, and
// an attempt stays due from its day until you've done it that week.
import { ACTIVITIES, DAILY } from './activities.js';
import { addDays } from './dates.js';
import { startOfWeek } from './stats.js';

export const WEEKLY_PB = DAILY.filter((type) => ACTIVITIES[type].pbDay);

// The date this week's attempt falls on, e.g. this week's Monday for pull-ups.
export function pbDueDate(type, day) {
  return addDays(startOfWeek(day), ACTIVITIES[type].pbDay - 1);
}

// Someone's best max set of `type` in the week containing `day`, or null.
export function weeklyAttempt(activities, userId, type, day) {
  const from = startOfWeek(day);
  const to = addDays(from, 6);
  let best = null;
  for (const a of activities) {
    if (a.userId !== userId || a.type !== type || !a.pbAttempt) continue;
    if (a.localDate < from || a.localDate > to) continue;
    if (!best || a.amount > best.amount) best = a;
  }
  return best;
}

// Has this week's attempt come round, with nothing logged for it yet?
export function attemptDue(activities, userId, type, day) {
  return day >= pbDueDate(type, day) && !weeklyAttempt(activities, userId, type, day);
}
