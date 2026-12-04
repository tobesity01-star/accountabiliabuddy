import { createStore } from './store/index.js';
import { ACTIVITIES, DEFAULT_ACTIVITY, MARKERS } from './activities.js';
import { today, addDays, formatLongDay, formatTime, formatMonth, parseISODate } from './dates.js';
import {
  buildTotals,
  totalFor,
  currentStreak,
  longestStreak,
  firstDate,
  startOfWeek,
  sumBetween,
  sumAll,
} from './stats.js';
import { renderTally } from './tally.js';

const TYPE = DEFAULT_ACTIVITY;
const GOAL = ACTIVITIES[TYPE].dailyGoal;
const SVG_NS = 'http://www.w3.org/2000/svg';
const WEEKS_STEP = 6;

const $ = (selector) => document.querySelector(selector);

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style') el.style.cssText = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const state = {
  store: null,
  user: null,
  members: [],
  activities: [],
  totals: new Map(),
  drawn: new Map(), // userId -> count last drawn on the board, so only new marks animate
  day: today(),
  weeks: WEEKS_STEP,
  unsubscribe: null,
  starting: false,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function errorText(err) {
  return err?.message || String(err);
}

function penOf(userId) {
  const i = state.members.findIndex((m) => m.id === userId);
  return `var(--marker-${MARKERS[Math.max(i, 0) % MARKERS.length]})`;
}

function nameOf(userId) {
  if (userId === state.user?.id) return 'You';
  return state.members.find((m) => m.id === userId)?.name ?? 'Someone';
}

function me() {
  return state.members.find((m) => m.id === state.user.id);
}

// You first, then everyone else in the order they joined.
function lanes() {
  return [...state.members].sort((a, b) => (a.id === state.user.id ? -1 : b.id === state.user.id ? 1 : 0));
}

function hitFor(userId) {
  return (day) => totalFor(state.totals, userId, day) >= GOAL;
}

function plural(n, word) {
  return `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
}

function recompute() {
  state.totals = buildTotals(state.activities);
}

function show(screen) {
  for (const id of ['screen-loading', 'screen-auth', 'screen-board']) $(`#${id}`).hidden = id !== screen;
  $('#logbar').hidden = screen !== 'screen-board';
}

let toastTimer = null;
function toast(message, { action, onAction, error = false } = {}) {
  const el = $('#toast');
  const button = el.querySelector('.toast-action');
  el.querySelector('.toast-msg').textContent = message;
  el.classList.toggle('is-error', error);
  button.hidden = !action;
  button.textContent = action ?? '';
  button.onclick = action
    ? () => {
        el.classList.remove('is-shown');
        onAction();
      }
    : null;
  el.classList.add('is-shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-shown'), error ? 7000 : 4500);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderAll() {
  $('#day-label').textContent = formatLongDay(state.day);
  $('#logbar').style.setProperty('--pen', penOf(state.user.id));
  $('#custom-dialog').style.setProperty('--pen', penOf(state.user.id));
  renderBoard();
  renderFeed();
  renderCalendar();
  renderStats();
}

function streakText(n) {
  return n === 0 ? 'No streak yet' : `${n}-day streak`;
}

function renderBoard() {
  const people = lanes();
  const board = $('#board');
  board.style.setProperty('--lanes', people.length);

  board.replaceChildren(
    ...people.map((m) => {
      const count = totalFor(state.totals, m.id, state.day);
      const previous = state.drawn.get(m.id) ?? count;
      state.drawn.set(m.id, count);

      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.classList.add('tally');
      renderTally(svg, { count, goal: GOAL, previous, label: `${count} of ${GOAL} pull-ups` });

      const left = GOAL - count;
      const status = left > 0 ? `${left} to go` : left === 0 ? 'Done' : `Done, plus ${-left}`;
      const streak = currentStreak(hitFor(m.id), state.day);

      return h(
        'article',
        { class: `lane${left <= 0 ? ' is-done' : ''}`, style: `--pen: ${penOf(m.id)}` },
        h('h2', { class: 'lane-name' }, nameOf(m.id)),
        h(
          'p',
          { class: 'lane-count' },
          h('span', { class: 'lane-n' }, String(count)),
          h('span', { class: 'lane-of' }, `/${GOAL}`),
        ),
        svg,
        h('p', { class: 'lane-status' }, status),
        h('p', { class: 'lane-streak' }, streakText(streak)),
      );
    }),
  );

  $('#board-note').textContent = boardNote(people);
}

// One line of nudge under the board, from your point of view.
function boardNote(people) {
  if (people.length < 2) return 'Waiting for your buddy to join. Send them the link to this app.';

  const left = (m) => GOAL - totalFor(state.totals, m.id, state.day);
  const everyone = people.length === 2 ? 'both' : 'all';
  const team = currentStreak((d) => people.every((m) => hitFor(m.id)(d)), state.day);
  const teamText = team > 0 ? ` Team streak: ${plural(team, 'day')}.` : '';
  const others = people.filter((m) => m.id !== state.user.id);
  const meLeft = left(me() ?? people[0]);
  const othersDone = others.filter((m) => left(m) <= 0);

  if (meLeft <= 0 && othersDone.length === others.length) {
    return `You ${everyone} hit ${GOAL} today.${teamText}`;
  }
  if (meLeft <= 0) {
    const waiting = others.find((m) => left(m) > 0);
    return `You're done. ${waiting.name} has ${left(waiting)} to go.${teamText}`;
  }
  if (othersDone.length > 0) {
    return `${othersDone[0].name} is done. You have ${meLeft} to go.${teamText}`;
  }
  return team > 0
    ? `Team streak: ${plural(team, 'day')}. Keep it going today.`
    : `Hit ${GOAL} on the same day to start a team streak.`;
}

function renderFeed() {
  const sets = state.activities
    .filter((a) => a.localDate === state.day)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  $('#feed-empty').hidden = sets.length > 0;
  $('#feed-list').replaceChildren(
    ...sets.map((a) => {
      const mine = a.userId === state.user.id;
      return h(
        'li',
        { class: `set${a.pending ? ' is-pending' : ''}`, style: `--pen: ${penOf(a.userId)}` },
        h('time', { datetime: a.createdAt }, formatTime(a.createdAt)),
        h('span', { class: 'set-who' }, nameOf(a.userId)),
        h('span', { class: 'set-amount' }, `+${a.amount}`),
        mine && !a.pending
          ? h(
              'button',
              {
                type: 'button',
                class: 'set-delete',
                'aria-label': `Delete your set of ${a.amount}`,
                onclick: () => deleteSet(a.id),
              },
              '×',
            )
          : h('span'),
      );
    }),
  );
}

function renderCalendar() {
  const people = lanes();
  const weekStart = startOfWeek(state.day);
  const start = addDays(weekStart, -7 * (state.weeks - 1));
  const last = addDays(weekStart, 6);
  const rows = [];

  for (let monday = start; monday <= last; monday = addDays(monday, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    const firstOfMonth = days.find((d) => d.endsWith('-01'));
    if (monday === start || firstOfMonth) {
      rows.push(h('p', { class: 'cal-month' }, formatMonth(firstOfMonth ?? monday)));
    }
    rows.push(h('div', { class: 'cal-week' }, days.map((d) => dayCell(d, people))));
  }

  rows.push(
    h(
      'ul',
      { class: 'cal-key' },
      people.map((m) =>
        h('li', { style: `--pen: ${penOf(m.id)}` }, h('span', { class: 'swatch' }), `${nameOf(m.id)}: full bar = ${GOAL}`),
      ),
    ),
  );

  $('#calendar').replaceChildren(...rows);
}

function dayCell(day, people) {
  const future = day > state.day;
  const classes = ['cal-day'];
  if (future) classes.push('is-future');
  if (day === state.day) classes.push('is-today');

  const counts = people.map((m) => [m, totalFor(state.totals, m.id, day)]);
  const label = future
    ? formatLongDay(day)
    : `${formatLongDay(day)}: ${counts.map(([m, n]) => `${nameOf(m.id)} ${n}`).join(', ')}`;

  return h(
    'div',
    { class: classes.join(' '), role: 'img', 'aria-label': label, title: label },
    h('span', { class: 'cal-num' }, String(parseISODate(day).getDate())),
    h(
      'span',
      { class: 'cal-bars' },
      future
        ? []
        : counts.map(([m, n]) =>
            h('span', {
              class: `cal-bar${n >= GOAL ? ' is-hit' : ''}`,
              style: `--pen: ${penOf(m.id)}; --fill: ${Math.min(1, n / GOAL)}`,
            }),
          ),
    ),
  );
}

function renderStats() {
  const people = lanes();
  const first = firstDate(state.activities);
  const weekStart = startOfWeek(state.day);
  const monthStart = `${state.day.slice(0, 8)}01`;

  const bestDay = (userId) => {
    let best = 0;
    for (const [key, n] of state.totals) if (key.startsWith(`${userId}|`)) best = Math.max(best, n);
    return best;
  };

  const rows = [
    ['Current streak', (m) => plural(currentStreak(hitFor(m.id), state.day), 'day')],
    ['Longest streak', (m) => plural(longestStreak(hitFor(m.id), first, state.day), 'day')],
    ['This week', (m) => sumBetween(state.totals, m.id, weekStart, state.day).toLocaleString()],
    ['This month', (m) => sumBetween(state.totals, m.id, monthStart, state.day).toLocaleString()],
    ['Best day', (m) => bestDay(m.id).toLocaleString()],
    ['All time', (m) => sumAll(state.activities, m.id).toLocaleString()],
  ];

  $('#stats').replaceChildren(
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('td'),
        people.map((m) => h('th', { scope: 'col', style: `--pen: ${penOf(m.id)}` }, nameOf(m.id))),
      ),
    ),
    h(
      'tbody',
      {},
      rows.map(([label, value]) =>
        h('tr', {}, h('th', { scope: 'row' }, label), people.map((m) => h('td', {}, value(m)))),
      ),
    ),
  );
}

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------

let pendingId = 0;

async function logSet(amount, localDate = state.day) {
  amount = Math.round(Number(amount));
  if (!Number.isFinite(amount) || amount < 1) return;

  const temp = {
    id: `pending-${++pendingId}`,
    userId: state.user.id,
    type: TYPE,
    amount,
    localDate,
    createdAt: new Date().toISOString(),
    pending: true,
  };
  state.activities.push(temp);
  recompute();
  renderAll();
  navigator.vibrate?.(12);

  try {
    const row = await state.store.addActivity({ type: TYPE, amount, localDate });
    const alreadyHere = state.activities.some((a) => a.id === row.id);
    state.activities = alreadyHere
      ? state.activities.filter((a) => a !== temp)
      : state.activities.map((a) => (a === temp ? row : a));
    recompute();
    renderAll();
    toast(`Logged ${plural(amount, 'pull-up')}`, {
      action: 'Undo',
      onAction: () => deleteSet(row.id, { undoing: true }),
    });
  } catch (err) {
    state.activities = state.activities.filter((a) => a !== temp);
    recompute();
    renderAll();
    toast(`Couldn't log that set (${errorText(err)}). Check your connection and try again.`, { error: true });
  }
}

async function deleteSet(id, { undoing = false } = {}) {
  const row = state.activities.find((a) => a.id === id);
  if (!row || row.pending) return;

  state.activities = state.activities.filter((a) => a.id !== id);
  recompute();
  renderAll();

  try {
    await state.store.deleteActivity(id);
    if (undoing) toast(`Removed that set of ${row.amount}`);
    else toast(`Deleted your set of ${row.amount}`, { action: 'Undo', onAction: () => logSet(row.amount, row.localDate) });
  } catch (err) {
    state.activities.push(row);
    recompute();
    renderAll();
    toast(`Couldn't delete that set (${errorText(err)}).`, { error: true });
  }
}

function onRemoteChange(event) {
  if (event.kind === 'insert') {
    const row = event.row;
    if (row.type !== TYPE || state.activities.some((a) => a.id === row.id)) return;
    // Our own insert can echo back before the request resolves; logSet swaps it in.
    if (row.userId === state.user.id && state.activities.some((a) => a.pending && a.amount === row.amount)) return;

    state.activities.push(row);
    recompute();
    renderAll();
    if (row.userId !== state.user.id && row.localDate === state.day) announce(row);
  }

  if (event.kind === 'delete') {
    if (!state.activities.some((a) => a.id === event.id)) return;
    state.activities = state.activities.filter((a) => a.id !== event.id);
    recompute();
    renderAll();
  }
}

function announce(row) {
  const name = nameOf(row.userId);
  const total = totalFor(state.totals, row.userId, row.localDate);
  const justFinished = total >= GOAL && total - row.amount < GOAL;
  toast(justFinished ? `${name} just hit ${GOAL}.` : `${name} logged ${row.amount}. They're on ${total}.`);
  navigator.vibrate?.([20, 60, 20]);
}

// ---------------------------------------------------------------------------
// Loading data and staying in sync
// ---------------------------------------------------------------------------

async function refresh() {
  const [members, activities] = await Promise.all([
    state.store.listMembers(),
    state.store.listActivities(TYPE),
  ]);
  const pending = state.activities.filter((a) => a.pending);
  state.members = members;
  state.activities = [...activities, ...pending];
  recompute();
  renderAll();
}

async function startBoard(user) {
  if (state.starting || state.user) return;
  state.starting = true;
  state.user = user;
  show('screen-loading');
  $('#loading-message').textContent = 'Loading…';
  $('#loading-retry').hidden = true;

  try {
    await refresh();
  } catch (err) {
    $('#loading-message').textContent = `Couldn't load your data: ${errorText(err)}`;
    $('#loading-retry').hidden = false;
    state.user = null;
    state.starting = false;
    $('#loading-retry').onclick = () => startBoard(user);
    return;
  }

  state.unsubscribe = state.store.subscribe(onRemoteChange);
  $('#demo-note').hidden = state.store.mode !== 'demo';
  $('#sign-out').textContent = state.store.mode === 'demo' ? 'Reset demo' : 'Sign out';
  show('screen-board');
  state.starting = false;
}

function stopBoard() {
  state.unsubscribe?.();
  state.unsubscribe = null;
  state.user = null;
  state.members = [];
  state.activities = [];
  state.drawn.clear();
}

// Phones freeze background tabs and drop live connections, so catch up
// whenever the app comes back to the front, and notice when the day rolls over.
function watchForChanges() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !state.user) return;
    state.day = today();
    refresh().catch(() => {});
  });
  setInterval(() => {
    if (state.user && today() !== state.day) {
      state.day = today();
      renderAll();
    }
  }, 30_000);
}

// ---------------------------------------------------------------------------
// Sign in
// ---------------------------------------------------------------------------

let authMode = 'signin';

function setAuthMode(mode) {
  authMode = mode;
  for (const button of document.querySelectorAll('[data-auth-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.authMode === mode));
  }
  const fields = $('#auth-form').elements;
  $('#name-field').hidden = mode !== 'signup';
  fields.namedItem('name').required = mode === 'signup';
  fields.namedItem('password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  $('#auth-submit').textContent = mode === 'signup' ? 'Create account' : 'Sign in';
}

function authMessage(text, { error = false } = {}) {
  const el = $('#auth-message');
  el.hidden = !text;
  el.textContent = text ?? '';
  el.classList.toggle('is-error', error);
}

function showAuth() {
  for (const [id, pen] of [['#auth-gate-a', 'blue'], ['#auth-gate-b', 'red']]) {
    const svg = $(id);
    svg.style.setProperty('--pen', `var(--marker-${pen})`);
    renderTally(svg, { count: 5, goal: 5, label: '' });
  }
  show('screen-auth');
}

function wireAuth() {
  for (const button of document.querySelectorAll('[data-auth-mode]')) {
    button.addEventListener('click', () => {
      setAuthMode(button.dataset.authMode);
      authMessage(null);
    });
  }

  $('#auth-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const fields = event.currentTarget.elements;
    const name = fields.namedItem('name').value.trim();
    const email = fields.namedItem('email').value.trim();
    const password = fields.namedItem('password').value;

    if (authMode === 'signup' && !name) return authMessage('Add your name so your buddy knows who you are.', { error: true });
    if (!email || !email.includes('@')) return authMessage('Enter the email address you use for this app.', { error: true });
    if (password.length < 6) return authMessage('Passwords need at least 6 characters.', { error: true });

    const submit = $('#auth-submit');
    submit.disabled = true;
    authMessage(null);
    try {
      if (authMode === 'signup') {
        const { needsConfirmation } = await state.store.signUp(email, password, name);
        if (needsConfirmation) {
          setAuthMode('signin');
          authMessage('Account created. Open the confirmation email we sent you, then come back here and sign in.');
          return;
        }
      } else {
        await state.store.signIn(email, password);
      }
      const user = await state.store.getUser();
      if (user) await startBoard(user);
    } catch (err) {
      authMessage(errorText(err), { error: true });
    } finally {
      submit.disabled = false;
    }
  });
}

// ---------------------------------------------------------------------------
// Log bar, custom amount and settings
// ---------------------------------------------------------------------------

function wireControls() {
  for (const button of document.querySelectorAll('[data-add]')) {
    button.addEventListener('click', () => logSet(Number(button.dataset.add)));
  }

  const custom = $('#custom-dialog');
  const amount = $('#custom-amount');
  const syncLabel = () => {
    const n = Math.max(1, Math.round(Number(amount.value) || 0));
    $('#custom-submit').textContent = `Log ${plural(n, 'pull-up')}`;
  };
  $('#open-custom').addEventListener('click', () => {
    custom.returnValue = '';
    syncLabel();
    custom.showModal();
    amount.select();
  });
  amount.addEventListener('input', syncLabel);
  for (const step of custom.querySelectorAll('[data-step]')) {
    step.addEventListener('click', () => {
      amount.value = Math.min(200, Math.max(1, (Number(amount.value) || 0) + Number(step.dataset.step)));
      syncLabel();
    });
  }
  custom.addEventListener('close', () => {
    if (custom.returnValue === 'log') logSet(Math.min(200, Number(amount.value)));
  });

  const settings = $('#settings-dialog');
  const openSettings = ({ install = false } = {}) => {
    $('#name-form').elements.namedItem('name').value = me()?.name ?? '';
    settings.showModal();
    if (install) $('#install-help').scrollIntoView({ block: 'nearest' });
  };
  $('#open-settings').addEventListener('click', () => openSettings());
  $('#install-button').addEventListener('click', () => openSettings({ install: true }));
  $('#close-settings').addEventListener('click', () => settings.close());

  $('#name-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = event.currentTarget.elements.namedItem('name').value.trim().slice(0, 30);
    if (!name) return;
    try {
      await state.store.renameMe(state.user.id, name);
      const mine = me();
      if (mine) mine.name = name;
      renderAll();
      settings.close();
      toast(`Saved. Your buddy sees you as ${name}.`);
    } catch (err) {
      toast(`Couldn't save your name (${errorText(err)}).`, { error: true });
    }
  });

  $('#sign-out').addEventListener('click', async () => {
    settings.close();
    const demo = state.store.mode === 'demo';
    stopBoard();
    await state.store.signOut().catch(() => {});
    if (demo) startBoard(await state.store.getUser());
    else showAuth();
  });

  $('#show-earlier').addEventListener('click', () => {
    state.weeks += WEEKS_STEP;
    renderCalendar();
  });

  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#install-button').hidden = Boolean(standalone);
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function main() {
  wireAuth();
  wireControls();
  watchForChanges();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  try {
    state.store = await createStore();
  } catch (err) {
    $('#loading-message').textContent = `Couldn't start the app: ${errorText(err)}`;
    return;
  }

  // Supabase warns against awaiting its calls inside this callback, so defer.
  state.store.onAuthChange((user) => {
    setTimeout(() => {
      if (user && !state.user) startBoard(user);
      if (!user && state.user) {
        stopBoard();
        showAuth();
      }
    }, 0);
  });

  const user = await state.store.getUser();
  if (user) startBoard(user);
  else showAuth();
}

main();
