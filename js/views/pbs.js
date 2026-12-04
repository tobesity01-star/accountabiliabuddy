// The PBs tab: a record board for each personal best, and how it got there.
import { state, penOf, nameOf, lanes } from '../state.js';
import { RECORDS } from '../activities.js';
import { $, h, toast, entryRow } from '../ui.js';
import { formatShortDay } from '../dates.js';
import { personalBest, attemptsWithRecords, setsNewRecord } from '../stats.js';
import { addEntry, deleteEntry } from '../actions.js';
import { openAmountSheet } from './amount-sheet.js';

const SHOWN = 10;

// Max sets list every attempt; hangs list only the ones that set a record,
// because every timed hang counts and the full list lives on the Hang tab.
const HISTORY = {
  max_pullups: { onlyRecords: false, empty: 'No max sets yet. Log one after an all-out set.' },
  dead_hang: { onlyRecords: true, empty: 'No hangs yet. Time one on the Hang tab.' },
};

const expanded = new Set();

export function initPbs({ goToHang }) {
  $('#log-max').addEventListener('click', () => {
    const best = personalBest(state.activities, state.user.id, RECORDS.max_pullups.counts);
    openAmountSheet({
      title: 'How many in one set?',
      note: best
        ? `Your PB is ${best.amount}. This set counts towards today's 50 too.`
        : "This set counts towards today's 50 too.",
      start: best ? best.amount + 1 : 10,
      pen: penOf(state.user.id),
      onLog: logMaxSet,
    });
  });
  $('#time-hang').addEventListener('click', goToHang);
}

async function logMaxSet(amount) {
  const row = await addEntry({ type: 'pullups', amount, pbAttempt: true });
  if (!row) return;
  const { isRecord, previous } = setsNewRecord(state.activities, row, RECORDS.max_pullups.counts);
  toast(
    isRecord ? `New PB: ${amount} pull-ups` : `Logged a max set of ${amount}. Your PB is still ${previous.amount}.`,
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
