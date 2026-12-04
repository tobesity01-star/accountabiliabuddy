import { formatHang } from './format.js';

// Every kind of thing you can log. Add running, gym sessions etc. here later;
// the database already stores any `type` with a numeric `amount`.
export const ACTIVITIES = {
  pullups: {
    label: 'Pull-ups',
    unit: 'reps',
    dailyGoal: 50,
    quickAdds: [1, 5, 10],
  },
  dead_hang: {
    label: 'Dead hang',
    unit: 'seconds',
  },
};

// The activity the Today board tracks against a daily goal.
export const DAILY = 'pullups';

// Personal bests shown on the PBs tab. `counts` picks which logged rows can
// set the record; the record is the biggest `amount` among them.
export const RECORDS = {
  max_pullups: {
    title: 'Max pull-ups',
    blurb: 'Most pull-ups in one unbroken set. Max sets count towards your daily 50 too.',
    counts: (a) => a.type === 'pullups' && a.pbAttempt,
    format: (n) => String(n),
    describe: (n) => `${n} pull-up${n === 1 ? '' : 's'}`,
  },
  dead_hang: {
    title: 'Dead hang',
    blurb: 'Your longest hang. Every hang you time counts.',
    counts: (a) => a.type === 'dead_hang',
    format: formatHang,
    describe: (n) => formatHang(n),
  },
};

// Marker colours, handed out in the order people joined.
export const MARKERS = ['blue', 'red', 'green', 'purple'];
