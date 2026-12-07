// Starts the app: sign-in, loading data, live updates, tabs and settings.
// Each tab's screen lives in js/views/.
import { createStore } from './store/index.js';
import { state, onChange, changed, penOf, nameOf, me, dailyTotal } from './state.js';
import { ACTIVITIES, DAILY, RECORDS, maxRecordFor } from './activities.js';
import { $, toast, errorText, buzz } from './ui.js';
import { formatHang, plural } from './format.js';
import { today, formatLongDay } from './dates.js';
import { setsNewRecord } from './stats.js';
import { WEEKLY_PB, attemptDue } from './pb-week.js';
import { renderTally } from './tally.js';
import { createDailyView } from './views/daily.js';
import { initHang, renderHang } from './views/hang.js';
import { initPbs, renderPbs } from './views/pbs.js';
import { initAmountSheet, openAmountSheet } from './views/amount-sheet.js';
import { logSet } from './actions.js';

// One tab per daily activity (Pull-ups, Chin-ups), then Hang and PBs.
// Their views are made in main(), once the page is ready.
const dailyViews = {};
const TABS = {
  ...Object.fromEntries(
    DAILY.map((type) => [type, { title: () => formatLongDay(state.day), render: () => dailyViews[type].render() }]),
  ),
  hang: { title: () => 'Dead hang', render: renderHang },
  pbs: { title: () => 'Personal bests', render: renderPbs },
};

const isDaily = (tab) => DAILY.includes(tab);

// ---------------------------------------------------------------------------
// Screens and tabs
// ---------------------------------------------------------------------------

function show(screen) {
  for (const id of ['screen-loading', 'screen-auth', 'screen-board']) $(`#${id}`).hidden = id !== screen;
  $('#dock').hidden = screen !== 'screen-board';
}

function renderCurrentTab() {
  if (!state.user) return;
  const tab = TABS[state.tab];
  $('#page-title').textContent = tab.title();
  $('#logbar').style.setProperty('--pen', penOf(state.user.id));
  markDueTabs();
  tab.render();
}

// A dot on the Pull-ups or Chin-ups tab while your PB attempt for this week
// is due there, so Tuesday's chin-ups don't get missed from the Pull-ups tab.
function markDueTabs() {
  for (const type of WEEKLY_PB) {
    const link = $(`.tabbar [data-tab="${type}"]`);
    const due = attemptDue(state.activities, state.user.id, type, state.day);
    link.classList.toggle('has-due', due);
    link.style.setProperty('--pen', penOf(state.user.id));
    if (due) link.setAttribute('aria-label', `${ACTIVITIES[type].label}, PB attempt due`);
    else link.removeAttribute('aria-label');
  }
}

function tabFromHash() {
  const name = location.hash.slice(1);
  if (name === 'today') return DAILY[0]; // the Pull-ups tab used to be called Today
  return name in TABS ? name : DAILY[0];
}

function switchTab(name) {
  state.tab = name;
  document.body.dataset.tab = name;
  for (const key of Object.keys(TABS)) $(`#view-${key}`).hidden = key !== name;
  for (const link of document.querySelectorAll('.tabbar [data-tab]')) {
    if (link.dataset.tab === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('#logbar').hidden = !isDaily(name);
  if (isDaily(name)) labelLogbar(name);
  renderCurrentTab();
  window.scrollTo(0, 0);
}

// The +1/+5/+10 buttons log whatever the current tab is about.
function labelLogbar(type) {
  const { one, many } = ACTIVITIES[type];
  $('#logbar').setAttribute('aria-label', `Log a set of ${many}`);
  for (const button of document.querySelectorAll('[data-add]')) {
    button.setAttribute('aria-label', `Log ${plural(Number(button.dataset.add), one)}`);
  }
}

// The toast and page padding sit above the bottom dock, whatever its height.
function trackDockHeight() {
  const dock = $('#dock');
  const update = () => document.documentElement.style.setProperty('--dock-h', `${dock.offsetHeight}px`);
  new ResizeObserver(update).observe(dock);
  update();
}

// ---------------------------------------------------------------------------
// Live updates from your buddy
// ---------------------------------------------------------------------------

function onRemoteChange(event) {
  if (event.kind === 'insert') {
    const row = event.row;
    if (state.activities.some((a) => a.id === row.id)) return;
    // Our own insert can echo back before the request resolves; addEntry swaps it in.
    const mine = row.userId === state.user.id;
    if (mine && state.activities.some((a) => a.pending && a.type === row.type && a.amount === row.amount)) return;

    state.activities.push(row);
    changed();
    if (!mine && row.localDate === state.day) announce(row);
  }

  if (event.kind === 'delete') {
    if (!state.activities.some((a) => a.id === event.id)) return;
    state.activities = state.activities.filter((a) => a.id !== event.id);
    changed();
  }
}

function announce(row) {
  const name = nameOf(row.userId);
  let message;

  if (row.type === 'dead_hang') {
    const { isRecord, previous } = setsNewRecord(state.activities, row, RECORDS.dead_hang.counts);
    message =
      isRecord && previous
        ? `${name} set a new dead hang PB: ${formatHang(row.amount)}.`
        : `${name} hung for ${formatHang(row.amount)}.`;
  } else if (row.pbAttempt && maxRecordFor(row.type)) {
    const { many } = ACTIVITIES[row.type];
    const { isRecord, previous } = setsNewRecord(state.activities, row, maxRecordFor(row.type).counts);
    message =
      isRecord && previous
        ? `${name} set a new PB: ${row.amount} ${many} in one set.`
        : `${name} went for a max set: ${row.amount} ${many}.`;
  } else if (isDaily(row.type)) {
    const { dailyGoal: goal, one, many } = ACTIVITIES[row.type];
    const total = dailyTotal(row.type, row.userId, row.localDate);
    message =
      total >= goal && total - row.amount < goal
        ? `${name} just hit ${goal} ${many}.`
        : `${name} logged ${plural(row.amount, one)}. They're on ${total}.`;
  } else {
    return;
  }

  toast(message);
  buzz([20, 60, 20]);
}

// ---------------------------------------------------------------------------
// Loading data and staying in sync
// ---------------------------------------------------------------------------

async function refresh() {
  const [members, activities] = await Promise.all([state.store.listMembers(), state.store.listActivities()]);
  const pending = state.activities.filter((a) => a.pending);
  state.members = members;
  state.activities = [...activities, ...pending];
  changed();
}

let starting = false;
let unsubscribe = null;

async function startBoard(user) {
  if (starting || state.user) return;
  starting = true;
  state.user = user;
  show('screen-loading');
  $('#loading-message').textContent = 'Loading…';
  $('#loading-retry').hidden = true;

  try {
    await refresh();
  } catch (err) {
    $('#loading-message').textContent = `Couldn't load your data: ${errorText(err)}`;
    $('#loading-retry').hidden = false;
    $('#loading-retry').onclick = () => startBoard(user);
    state.user = null;
    starting = false;
    return;
  }

  unsubscribe = state.store.subscribe(onRemoteChange);
  $('#demo-note').hidden = state.store.mode !== 'demo';
  if (state.store.forced) {
    $('#demo-note').textContent =
      "Test mode: you opened the app with ?demo, so nothing here touches the real database. Sam isn't real.";
  }
  $('#sign-out').textContent = state.store.mode === 'demo' ? 'Reset demo' : 'Sign out';
  show('screen-board');
  switchTab(tabFromHash());
  starting = false;
}

function stopBoard() {
  unsubscribe?.();
  unsubscribe = null;
  state.user = null;
  state.members = [];
  state.activities = [];
  for (const view of Object.values(dailyViews)) view.reset();
}

// Phones freeze background apps and drop live connections, so catch up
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
      changed();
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
// Settings and the log buttons
// ---------------------------------------------------------------------------

function wireLogbar() {
  for (const button of document.querySelectorAll('[data-add]')) {
    button.addEventListener('click', () => {
      if (isDaily(state.tab)) logSet(state.tab, Number(button.dataset.add));
    });
  }

  $('#open-custom').addEventListener('click', () => {
    const type = state.tab;
    if (!isDaily(type)) return;
    openAmountSheet({
      title: `How many ${ACTIVITIES[type].many} in that set?`,
      noun: ACTIVITIES[type].one,
      start: 12,
      pen: penOf(state.user.id),
      onLog: (n) => logSet(type, n),
    });
  });
}

function wireSettings() {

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
      changed();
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

  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#install-button').hidden = Boolean(standalone);
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function main() {
  wireAuth();
  wireLogbar();
  wireSettings();
  initAmountSheet();
  for (const type of DAILY) dailyViews[type] = createDailyView(type);
  initHang();
  initPbs({ goToHang: () => (location.hash = '#hang') });
  watchForChanges();
  trackDockHeight();
  onChange(renderCurrentTab);
  window.addEventListener('hashchange', () => {
    if (state.user) switchTab(tabFromHash());
  });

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
