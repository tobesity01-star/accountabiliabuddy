// The app's data in memory, plus helpers for reading it. Anything that changes
// `state` calls changed() afterwards so the screen redraws.
import { today } from './dates.js';
import { DAILY, MARKERS } from './activities.js';
import { buildTotals, totalFor } from './stats.js';

export const state = {
  store: null,
  user: null,
  members: [],
  activities: [],
  totals: new Map(), // daily pull-up totals, see stats.buildTotals
  day: today(),
  tab: 'today',
};

const listeners = new Set();

export function onChange(fn) {
  listeners.add(fn);
}

export function changed() {
  state.totals = buildTotals(state.activities, DAILY);
  for (const fn of listeners) fn();
}

export function penOf(userId) {
  const i = state.members.findIndex((m) => m.id === userId);
  return `var(--marker-${MARKERS[Math.max(i, 0) % MARKERS.length]})`;
}

export function nameOf(userId) {
  if (userId === state.user?.id) return 'You';
  return state.members.find((m) => m.id === userId)?.name ?? 'Someone';
}

export function me() {
  return state.members.find((m) => m.id === state.user?.id);
}

// You first, then everyone else in the order they joined.
export function lanes() {
  return [...state.members].sort((a, b) => (a.id === state.user.id ? -1 : b.id === state.user.id ? 1 : 0));
}

export function dailyTotal(userId, day = state.day) {
  return totalFor(state.totals, userId, day);
}
