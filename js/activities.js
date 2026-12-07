import { formatHang, plural } from './format.js';

// Every kind of thing you can log. Add running, gym sessions etc. here later;
// the database already stores any `type` with a numeric `amount`.
// pbDay: the weekday of the weekly PB attempt (1 = Monday ... 7 = Sunday).
export const ACTIVITIES = {
  pullups: {
    label: 'Pull-ups',
    one: 'pull-up',
    many: 'pull-ups',
    unit: 'reps',
    dailyGoal: 50,
    quickAdds: [1, 5, 10],
    pbDay: 1,
  },
  chinups: {
    label: 'Chin-ups',
    one: 'chin-up',
    many: 'chin-ups',
    unit: 'reps',
    dailyGoal: 50,
    quickAdds: [1, 5, 10],
    pbDay: 2,
  },
  dead_hang: {
    label: 'Dead hang',
    unit: 'seconds',
  },
};

// Activities with a daily goal. Each gets its own tab with a tally board,
// in this order. The first one is the tab the app opens on.
export const DAILY = ['pullups', 'chinups'];

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Personal bests shown on the PBs tab. `counts` picks which logged rows can
// set the record; the record is the biggest `amount` among them.
export const RECORDS = {
  max_pullups: maxSetRecord('pullups'),
  max_chinups: maxSetRecord('chinups'),
  dead_hang: {
    title: 'Dead hang',
    blurb: 'Your longest hang. Every hang you time counts.',
    counts: (a) => a.type === 'dead_hang',
    format: formatHang,
    describe: (n) => formatHang(n),
  },
};

// The "most reps in one set" record for a daily activity. Max sets are logged
// as PB attempts and count towards that day's goal too.
function maxSetRecord(type) {
  const { label, one, many, dailyGoal, pbDay } = ACTIVITIES[type];
  const weekly = pbDay ? ` Go for it every ${WEEKDAYS[pbDay - 1]}.` : '';
  return {
    title: `Max ${label.toLowerCase()}`,
    blurb: `Most ${many} in one unbroken set.${weekly} Max sets count towards your daily ${dailyGoal} too.`,
    counts: (a) => a.type === type && a.pbAttempt,
    format: (n) => String(n),
    describe: (n) => plural(n, one),
  };
}

export function maxRecordFor(type) {
  return RECORDS[`max_${type}`];
}

// Marker colours, handed out in the order people joined.
export const MARKERS = ['blue', 'red', 'green', 'purple'];
