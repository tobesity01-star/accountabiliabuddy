// Demo mode: no account, everything lives in this browser, and a made-up buddy
// logs a set or a hang every so often so you can see live updates working.
// Bump KEY whenever seed() changes, so existing demos pick up the new data.
import { today, addDays } from '../dates.js';
import { WEEKLY_PB, pbDueDate, attemptDue } from '../pb-week.js';

const KEY = 'accountabiliabuddy-demo-v4';
const ME = 'demo-me';
const BUDDY = 'demo-buddy';
const BUDDY_INTERVAL_MS = 40_000;

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
}

// Deterministic so the seeded history looks the same on every reset.
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function splitIntoSets(total, rand) {
  const sets = [];
  let left = total;
  while (left > 0) {
    const size = Math.min(left, [5, 8, 10, 12, 15][Math.floor(rand() * 5)]);
    sets.push(size);
    left -= size;
  }
  return sets;
}

function seed() {
  const rand = rng(42);
  const now = today();
  const activities = [];
  const log = (userId, localDate, type, amount, hour, minute, pbAttempt = false) => {
    const [y, m, d] = localDate.split('-').map(Number);
    activities.push({
      id: uid(),
      userId,
      type,
      amount,
      localDate,
      pbAttempt,
      createdAt: new Date(y, m - 1, d, hour, minute).toISOString(),
    });
  };

  // Pull-ups for the last 40 days, chin-ups for the last 16 (newer habit).
  for (const [type, days, startHour] of [['pullups', 40, 7], ['chinups', 16, 12]]) {
    for (let back = days; back >= 1; back--) {
      const date = addDays(now, -back);
      for (const [userId, missChance] of [[ME, 0.18], [BUDDY, 0.1]]) {
        const missed = rand() < missChance;
        const total = missed ? Math.floor(rand() * 35) : 50 + Math.floor(rand() * 3) * 5;
        let hour = startHour + Math.floor(rand() * 4);
        for (const amount of splitIntoSets(total, rand)) {
          log(userId, date, type, amount, Math.min(hour, 22), Math.floor(rand() * 60));
          hour += 1 + Math.floor(rand() * 3);
        }
      }
    }
  }

  // Weekly PB attempts, on Mondays for pull-ups and Tuesdays for chin-ups:
  // [weeks ago, reps]. This week, Sam has done pull-ups and you haven't.
  const maxSets = {
    pullups: {
      [ME]: [[5, 14], [4, 15], [3, 15], [2, 17], [1, 16]],
      [BUDDY]: [[5, 16], [4, 17], [3, 19], [2, 19], [1, 20], [0, 21]],
    },
    chinups: {
      [ME]: [[2, 16], [1, 18]],
      [BUDDY]: [[2, 15], [1, 17]],
    },
  };
  for (const [type, byPerson] of Object.entries(maxSets)) {
    const due = pbDueDate(type, now);
    for (const [userId, sets] of Object.entries(byPerson)) {
      for (const [weeksAgo, reps] of sets) {
        log(userId, addDays(due, -7 * weeksAgo), type, reps, weeksAgo ? 19 : 6, 5, true);
      }
    }
  }
  // Dead hangs: [days ago, seconds].
  const hangs = {
    [ME]: [[30, 41.5], [24, 47], [17, 45.2], [10, 55.8], [4, 62.3], [1, 58]],
    [BUDDY]: [[29, 38], [22, 44.1], [15, 52.7], [8, 49.9], [3, 66.4]],
  };
  for (const userId of [ME, BUDDY]) {
    for (const [back, secs] of hangs[userId]) log(userId, addDays(now, -back), 'dead_hang', secs, 19, 20);
  }

  // Today: your buddy has made a start, you haven't.
  log(BUDDY, now, 'pullups', 10, 7, 12);
  log(BUDDY, now, 'pullups', 10, 7, 31);
  log(BUDDY, now, 'chinups', 8, 7, 45);

  activities.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return {
    members: [
      { id: ME, name: 'You', joined: '2026-01-01T00:00:00Z' },
      { id: BUDDY, name: 'Sam', joined: '2026-01-02T00:00:00Z' },
    ],
    activities,
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Storage blocked or corrupt: fall through to a fresh seed.
  }
  const data = seed();
  save(data);
  return data;
}

function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Private mode etc. The demo still works, it just won't survive a reload.
  }
}

export function createDemoStore() {
  let data = load();
  const listeners = new Set();
  let buddyTimer = null;

  const emit = (event) => listeners.forEach((fn) => fn(event));

  function buddyLogs(type, amount, pbAttempt = false) {
    const row = {
      id: uid(),
      userId: BUDDY,
      type,
      amount,
      localDate: today(),
      pbAttempt,
      createdAt: new Date().toISOString(),
    };
    data.activities.push(row);
    save(data);
    emit({ kind: 'insert', row });
  }

  // Sometimes this week's PB attempt if it's due, otherwise a hang one time in
  // five, or a set of pull-ups or chin-ups.
  function buddyDoesSomething() {
    if (document.hidden) return;
    const date = today();
    const owed = WEEKLY_PB.find((type) => attemptDue(data.activities, BUDDY, type, date));
    if (owed && Math.random() < 0.3) {
      const tries = data.activities.filter((a) => a.userId === BUDDY && a.type === owed && a.pbAttempt);
      const best = Math.max(12, ...tries.map((a) => a.amount));
      buddyLogs(owed, best - 2 + Math.floor(Math.random() * 4), true);
      return;
    }
    const roll = Math.random();
    const type = roll < 0.2 ? 'dead_hang' : roll < 0.55 ? 'chinups' : 'pullups';
    if (type === 'dead_hang') {
      buddyLogs(type, Math.round((35 + Math.random() * 35) * 10) / 10);
      return;
    }
    const done = data.activities
      .filter((a) => a.userId === BUDDY && a.localDate === date && a.type === type)
      .reduce((sum, a) => sum + a.amount, 0);
    if (done < 60) buddyLogs(type, [5, 8, 10][Math.floor(Math.random() * 3)]);
  }

  return {
    mode: 'demo',

    async getUser() {
      return { id: ME, email: 'demo' };
    },

    onAuthChange() {
      return () => {};
    },

    async signOut() {
      try {
        localStorage.removeItem(KEY);
      } catch {
        // Nothing stored, nothing to clear.
      }
      data = load();
    },

    async listMembers() {
      return structuredClone(data.members);
    },

    async renameMe(userId, name) {
      const me = data.members.find((m) => m.id === userId);
      if (me) me.name = name;
      save(data);
    },

    async listActivities() {
      return structuredClone(data.activities);
    },

    async addActivity({ type, amount, localDate, pbAttempt = false }) {
      const row = {
        id: uid(),
        userId: ME,
        type,
        amount,
        localDate,
        pbAttempt,
        createdAt: new Date().toISOString(),
      };
      data.activities.push(row);
      save(data);
      return structuredClone(row);
    },

    async deleteActivity(id) {
      data.activities = data.activities.filter((a) => a.id !== id);
      save(data);
    },

    subscribe(callback) {
      listeners.add(callback);
      if (!buddyTimer) buddyTimer = setInterval(buddyDoesSomething, BUDDY_INTERVAL_MS);
      return () => {
        listeners.delete(callback);
        if (listeners.size === 0) {
          clearInterval(buddyTimer);
          buddyTimer = null;
        }
      };
    },
  };
}
