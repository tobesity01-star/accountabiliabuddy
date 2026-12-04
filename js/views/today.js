// The Today tab: the tally board, today's sets, the history calendar and totals.
import { state, penOf, nameOf, me, lanes, dailyTotal } from '../state.js';
import { ACTIVITIES, DAILY } from '../activities.js';
import { $, h, SVG_NS, entryRow } from '../ui.js';
import { plural } from '../format.js';
import { addDays, formatLongDay, formatTime, formatMonth, parseISODate } from '../dates.js';
import { currentStreak, longestStreak, firstDate, startOfWeek, sumBetween, sumAll } from '../stats.js';
import { renderTally } from '../tally.js';
import { logSet, deleteEntry } from '../actions.js';

const GOAL = ACTIVITIES[DAILY].dailyGoal;
const WEEKS_STEP = 6;

const drawn = new Map(); // userId -> count last drawn, so only new marks animate
let weeks = WEEKS_STEP;

const hitFor = (userId) => (day) => dailyTotal(userId, day) >= GOAL;

export function resetToday() {
  drawn.clear();
  weeks = WEEKS_STEP;
}

export function initToday() {
  for (const button of document.querySelectorAll('[data-add]')) {
    button.addEventListener('click', () => logSet(Number(button.dataset.add)));
  }
  $('#show-earlier').addEventListener('click', () => {
    weeks += WEEKS_STEP;
    renderCalendar();
  });
}

export function renderToday() {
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
      const count = dailyTotal(m.id);
      const previous = drawn.get(m.id) ?? count;
      drawn.set(m.id, count);

      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.classList.add('tally');
      renderTally(svg, { count, goal: GOAL, previous, label: `${count} of ${GOAL} pull-ups` });

      const left = GOAL - count;
      const status = left > 0 ? `${left} to go` : left === 0 ? 'Done' : `Done, plus ${-left}`;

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
        h('p', { class: 'lane-streak' }, streakText(currentStreak(hitFor(m.id), state.day))),
      );
    }),
  );

  $('#board-note').textContent = boardNote(people);
}

// One line of nudge under the board, from your point of view.
function boardNote(people) {
  if (people.length < 2) return 'Waiting for your buddy to join. Send them the link to this app.';

  const left = (m) => GOAL - dailyTotal(m.id);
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
    .filter((a) => a.type === DAILY && a.localDate === state.day)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  $('#feed-empty').hidden = sets.length > 0;
  $('#feed-list').replaceChildren(
    ...sets.map((a) => {
      const mine = a.userId === state.user.id && !a.pending;
      return entryRow({
        pen: penOf(a.userId),
        when: formatTime(a.createdAt),
        whenISO: a.createdAt,
        who: nameOf(a.userId),
        tag: a.pbAttempt ? 'max set' : null,
        value: `+${a.amount}`,
        pending: a.pending,
        onDelete: mine ? () => deleteEntry(a.id) : null,
        deleteLabel: `Delete your set of ${a.amount}`,
      });
    }),
  );
}

function renderCalendar() {
  const people = lanes();
  const weekStart = startOfWeek(state.day);
  const start = addDays(weekStart, -7 * (weeks - 1));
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

  const counts = people.map((m) => [m, dailyTotal(m.id, day)]);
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
  const first = firstDate(state.activities, DAILY);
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
    ['All time', (m) => sumAll(state.activities, m.id, DAILY).toLocaleString()],
  ];

  $('#stats').replaceChildren(
    h(
      'thead',
      {},
      h('tr', {}, h('td'), people.map((m) => h('th', { scope: 'col', style: `--pen: ${penOf(m.id)}` }, nameOf(m.id)))),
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
