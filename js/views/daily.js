// A daily tab (Pull-ups, Chin-ups): this week's PB attempt when it's due, the
// tally board, today's sets, the history calendar and totals for one activity
// with a daily goal. app.js makes one per entry in DAILY, each drawing into its
// own <div id="view-TYPE">.
import { state, penOf, nameOf, me, lanes, dailyTotal } from '../state.js';
import { ACTIVITIES, WEEKDAYS, maxRecordFor } from '../activities.js';
import { $, h, SVG_NS, entryRow } from '../ui.js';
import { plural } from '../format.js';
import { addDays, formatLongDay, formatShortDay, formatTime, formatMonth, parseISODate } from '../dates.js';
import {
  currentStreak,
  longestStreak,
  firstDate,
  startOfWeek,
  sumBetween,
  sumAll,
  personalBest,
  setsNewRecord,
} from '../stats.js';
import { pbDueDate, weeklyAttempt } from '../pb-week.js';
import { renderTally } from '../tally.js';
import { deleteEntry } from '../actions.js';
import { openMaxSetSheet } from './pbs.js';

const WEEKS_STEP = 6;

function streakText(n) {
  return n === 0 ? 'No streak yet' : `${n}-day streak`;
}

function section(id, title, ...children) {
  return h('section', { class: 'section', 'aria-labelledby': id }, h('h2', { id }, title), ...children);
}

export function createDailyView(type) {
  const { one, many, dailyGoal: GOAL, pbDay } = ACTIVITIES[type];
  const root = $(`#view-${type}`);

  const drawn = new Map(); // userId -> count last drawn, so only new marks animate
  let weeks = WEEKS_STEP;

  const total = (userId, day = state.day) => dailyTotal(type, userId, day);
  const hitFor = (userId) => (day) => total(userId, day) >= GOAL;

  // ---- The page skeleton, filled in by render() ----
  const pbCard = h('section', { class: 'pb-day', 'aria-labelledby': `${type}-pb-day-heading`, hidden: true });
  const board = h('section', { class: 'board', 'aria-label': `Today's ${many}` });
  const note = h('p', { class: 'board-note' });
  const feedList = h('ol', { class: 'feed-list' });
  const feedEmpty = h('p', { class: 'empty', hidden: true }, 'Nothing logged yet today. Tap a number below after each set.');
  const calendar = h('div');
  const stats = h('table', { class: 'stats' });
  const showEarlier = h(
    'button',
    {
      type: 'button',
      class: 'btn btn-quiet show-earlier',
      onclick: () => {
        weeks += WEEKS_STEP;
        renderCalendar();
      },
    },
    'Show earlier weeks',
  );

  root.replaceChildren(
    pbCard,
    board,
    note,
    section(`${type}-feed-heading`, `Today's ${many}`, feedList, feedEmpty),
    section(
      `${type}-history-heading`,
      'History',
      h('div', { class: 'cal-head', 'aria-hidden': 'true' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('span', {}, d))),
      calendar,
      showEarlier,
    ),
    section(`${type}-stats-heading`, 'Numbers', stats),
  );

  // ---- Drawing ----

  // This week's max set. It shows from its day (Monday for pull-ups) and stays
  // until everyone has had a go, then for the rest of the day the last one did.
  function renderPbDay() {
    if (!pbDay) return;
    const people = lanes();
    const due = pbDueDate(type, state.day);
    const attempts = people.map((m) => [m, weeklyAttempt(state.activities, m.id, type, state.day)]);
    const show =
      state.day >= due && (state.day === due || attempts.some(([, a]) => !a || a.localDate === state.day));
    pbCard.hidden = !show;
    if (!show) return;

    const dayName = WEEKDAYS[pbDay - 1];
    const record = maxRecordFor(type);
    const mine = attempts.find(([m]) => m.id === state.user.id)?.[1];
    const waiting = attempts.filter(([m, a]) => !a && m.id !== state.user.id).map(([m]) => m);

    let text;
    if (!mine) {
      const best = personalBest(state.activities, state.user.id, record.counts);
      const when = state.day === due ? `One all-out set of ${many}.` : `Still to do from ${dayName}.`;
      text = `${when} ${best ? `Your PB is ${best.amount}.` : 'Your first one sets your PB.'}`;
    } else if (waiting.length > 0) {
      text = `Yours is in. Waiting on ${waiting.map((m) => m.name).join(' and ')}.`;
    } else {
      const everyone = people.length === 2 ? 'both' : 'all';
      text = people.length < 2 ? 'Yours is in for this week.' : `You've ${everyone} had a go this week.`;
    }

    pbCard.style.setProperty('--lanes', people.length);
    pbCard.replaceChildren(
      h('h2', { id: `${type}-pb-day-heading` }, `PB ${dayName}`),
      h('p', { class: 'pb-day-note' }, text),
      h(
        'div',
        { class: 'pb-day-lanes' },
        attempts.map(([m, a]) => {
          const isRecord = a && setsNewRecord(state.activities, a, record.counts).isRecord;
          return h(
            'article',
            { class: 'lane', style: `--pen: ${penOf(m.id)}` },
            h('h3', { class: 'lane-name' }, nameOf(m.id)),
            a
              ? h('p', { class: 'pb-day-value' }, String(a.amount), isRecord ? h('span', { class: 'set-tag' }, 'PB') : null)
              : h('p', { class: 'pb-day-todo' }, 'Not yet'),
            a ? h('p', { class: 'lane-streak' }, a.localDate === state.day ? 'Today' : formatShortDay(a.localDate)) : null,
          );
        }),
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-pen pb-day-log',
          style: `--pen: ${penOf(state.user.id)}`,
          hidden: Boolean(mine),
          onclick: () => openMaxSetSheet(type),
        },
        'Log your max set',
      ),
    );
  }

  function renderBoard() {
    const people = lanes();
    board.style.setProperty('--lanes', people.length);

    board.replaceChildren(
      ...people.map((m) => {
        const count = total(m.id);
        const previous = drawn.get(m.id) ?? count;
        drawn.set(m.id, count);

        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.classList.add('tally');
        renderTally(svg, { count, goal: GOAL, previous, label: `${count} of ${GOAL} ${many}` });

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

    note.textContent = boardNote(people);
  }

  // One line of nudge under the board, from your point of view.
  function boardNote(people) {
    if (people.length < 2) return 'Waiting for your buddy to join. Send them the link to this app.';

    const left = (m) => GOAL - total(m.id);
    const everyone = people.length === 2 ? 'both' : 'all';
    const team = currentStreak((d) => people.every((m) => hitFor(m.id)(d)), state.day);
    const teamText = team > 0 ? ` Team streak: ${plural(team, 'day')}.` : '';
    const others = people.filter((m) => m.id !== state.user.id);
    const meLeft = left(me() ?? people[0]);
    const othersDone = others.filter((m) => left(m) <= 0);

    if (meLeft <= 0 && othersDone.length === others.length) {
      return `You ${everyone} hit ${GOAL} ${many} today.${teamText}`;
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
      : `Hit ${GOAL} ${many} on the same day to start a team streak.`;
  }

  function renderFeed() {
    const sets = state.activities
      .filter((a) => a.type === type && a.localDate === state.day)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    feedEmpty.hidden = sets.length > 0;
    feedList.replaceChildren(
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
          deleteLabel: `Delete your set of ${plural(a.amount, one)}`,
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
          h(
            'li',
            { style: `--pen: ${penOf(m.id)}` },
            h('span', { class: 'swatch' }),
            `${nameOf(m.id)}: full bar = ${GOAL}`,
          ),
        ),
      ),
    );

    calendar.replaceChildren(...rows);
  }

  function dayCell(day, people) {
    const future = day > state.day;
    const classes = ['cal-day'];
    if (future) classes.push('is-future');
    if (day === state.day) classes.push('is-today');

    const counts = people.map((m) => [m, total(m.id, day)]);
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
    const totals = state.totals.get(type);
    const first = firstDate(state.activities, type);
    const weekStart = startOfWeek(state.day);
    const monthStart = `${state.day.slice(0, 8)}01`;

    const bestDay = (userId) => {
      let best = 0;
      for (const [key, n] of totals) if (key.startsWith(`${userId}|`)) best = Math.max(best, n);
      return best;
    };

    const rows = [
      ['Current streak', (m) => plural(currentStreak(hitFor(m.id), state.day), 'day')],
      ['Longest streak', (m) => plural(longestStreak(hitFor(m.id), first, state.day), 'day')],
      ['This week', (m) => sumBetween(totals, m.id, weekStart, state.day).toLocaleString()],
      ['This month', (m) => sumBetween(totals, m.id, monthStart, state.day).toLocaleString()],
      ['Best day', (m) => bestDay(m.id).toLocaleString()],
      ['All time', (m) => sumAll(state.activities, m.id, type).toLocaleString()],
    ];

    stats.replaceChildren(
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

  return {
    render() {
      renderPbDay();
      renderBoard();
      renderFeed();
      renderCalendar();
      renderStats();
    },
    // Forget what was drawn, e.g. after signing out.
    reset() {
      drawn.clear();
      weeks = WEEKS_STEP;
    },
  };
}
