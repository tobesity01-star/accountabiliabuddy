// The PBs tab: a record board for each personal best, and how it got there.
import { state, penOf, nameOf, lanes } from '../state.js';
import { ACTIVITIES, RECORDS, maxRecordFor } from '../activities.js';
import { $, h, toast, entryRow } from '../ui.js';
import { formatShortDay } from '../dates.js';
import { personalBest, attemptsWithRecords, setsNewRecord } from '../stats.js';
import { addEntry, deleteEntry } from '../actions.js';
import { openAmountSheet } from './amount-sheet.js';

const SHOWN = 10;

// Max sets list every attempt; hangs list only the ones that set a record,
// because every timed hang counts and the full list lives on the Hang tab.
const MAX_SETS = { onlyRecords: false, empty: 'No max sets yet. Log one after an all-out set.' };
const HISTORY = {
  max_pullups: MAX_SETS,
  max_chinups: MAX_SETS,
  dead_hang: { onlyRecords: true, empty: 'No hangs yet. Time one on the Hang tab.' },
};

const expanded = new Set();

export function initPbs({ goToHang }) {
  // <button data-log-max="chinups"> logs a max set of chin-ups, and so on.
  for (const button of document.querySelectorAll('[data-log-max]')) {
    button.addEventListener('click', () => openMaxSetSheet(button.dataset.logMax));
  }
  $('#time-hang').addEventListener('click', goToHang);
}

// Asks how many reps were in an all-out set, then logs it as a PB attempt.
export function openMaxSetSheet(type) {
  const { one, many, dailyGoal } = ACTIVITIES[type];
  const best = personalBest(state.activities, state.user.id, maxRecordFor(type).counts);
  const counts = `This set counts towards today's ${dailyGoal} ${many} too.`;
  openAmountSheet({
    title: `How many ${many} in one set?`,
    noun: one,
    note: best ? `Your PB is ${best.amount}. ${counts}` : counts,
    start: best ? best.amount + 1 : 10,
    pen: penOf(state.user.id),
    onLog: (amount) => logMaxSet(type, amount),
  });
}

async function logMaxSet(type, amount) {
  const row = await addEntry({ type, amount, pbAttempt: true });
  if (!row) return;
  const { isRecord, previous } = setsNewRecord(state.activities, row, maxRecordFor(type).counts);
  toast(
    isRecord
      ? `New PB: ${amount} ${ACTIVITIES[type].many}`
      : `Logged a max set of ${amount}. Your PB is still ${previous.amount}.`,
    { action: 'Undo', onAction: () => deleteEntry(row.id, { undoing: true }) },
  );
}

export function renderPbs() {
  for (const [key, record] of Object.entries(RECORDS)) {
    renderRecordBoard(key, record);
    renderHistory(key, record);
  }
}

function renderRecordBoard(key, record) {
  const people = lanes();
  const bests = people.map((m) => [m, personalBest(state.activities, m.id, record.counts)]);
  const board = $(`#pb-board-${key}`);
  board.style.setProperty('--lanes', people.length);

  board.replaceChildren(
    ...bests.map(([m, best]) =>
      h(
        'article',
        { class: 'lane', style: `--pen: ${penOf(m.id)}` },
        h('h3', { class: 'lane-name' }, nameOf(m.id)),
        h('p', { class: 'record-value' }, best ? record.format(best.amount) : '–'),
        h('p', { class: 'lane-streak' }, best ? `Set ${formatShortDay(best.localDate)}` : 'Nothing yet'),
      ),
    ),
  );

  $(`#pb-note-${key}`).textContent = leaderNote(bests, record);
}

function leaderNote(bests, record) {
  const set = bests.filter(([, best]) => best);
  if (bests.length < 2 || set.length < 2) return '';
  const sorted = [...set].sort((a, b) => b[1].amount - a[1].amount);
  const [[leader, top], [, second]] = sorted;
  const gap = Math.round((top.amount - second.amount) * 10) / 10;
  if (gap === 0) return 'All square at the top.';
  const who = leader.id === state.user.id ? 'You lead' : `${leader.name} leads`;
  return `${who} by ${record.format(gap)}.`;
}

function renderHistory(key, record) {
  const { onlyRecords, empty } = HISTORY[key];
  let rows = attemptsWithRecords(state.activities, record.counts);
  if (onlyRecords) rows = rows.filter((a) => a.isRecord);
  const total = rows.length;
  if (!expanded.has(key)) rows = rows.slice(0, SHOWN);

  $(`#pb-list-${key}`).replaceChildren(
    ...rows.map((a) =>
      entryRow({
        pen: penOf(a.userId),
        when: formatShortDay(a.localDate),
        whenISO: a.createdAt,
        who: nameOf(a.userId),
        tag: a.isRecord ? 'PB' : null,
        value: record.format(a.amount),
        onDelete: a.userId === state.user.id ? () => deleteEntry(a.id) : null,
        deleteLabel: `Delete your ${record.describe(a.amount)}`,
      }),
    ),
  );

  const emptyEl = $(`#pb-empty-${key}`);
  emptyEl.textContent = empty;
  emptyEl.hidden = total > 0;

  const more = $(`#pb-more-${key}`);
  more.hidden = expanded.has(key) || total <= SHOWN;
  more.textContent = `Show all ${total}`;
  more.onclick = () => {
    expanded.add(key);
    renderHistory(key, record);
  };
}
