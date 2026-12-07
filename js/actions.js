// Logging and deleting entries, shared by every screen. Changes show on screen
// straight away and are rolled back if saving fails.
import { state, changed } from './state.js';
import { ACTIVITIES } from './activities.js';
import { toast, errorText, buzz } from './ui.js';
import { formatHang, plural } from './format.js';

let pendingId = 0;

export function describe(row) {
  if (row.type === 'dead_hang') return `hang of ${formatHang(row.amount)}`;
  const reps = ACTIVITIES[row.type]?.one ? plural(row.amount, ACTIVITIES[row.type].one) : String(row.amount);
  return row.pbAttempt ? `max set of ${reps}` : `set of ${reps}`;
}

// Saves an entry and returns the saved row, or null if it failed.
export async function addEntry({ type, amount, pbAttempt = false, localDate = state.day }) {
  const temp = {
    id: `pending-${++pendingId}`,
    userId: state.user.id,
    type,
    amount,
    localDate,
    pbAttempt,
    createdAt: new Date().toISOString(),
    pending: true,
  };
  state.activities.push(temp);
  changed();
  buzz(12);

  try {
    const row = await state.store.addActivity({ type, amount, localDate, pbAttempt });
    const alreadyHere = state.activities.some((a) => a.id === row.id);
    state.activities = alreadyHere
      ? state.activities.filter((a) => a !== temp)
      : state.activities.map((a) => (a === temp ? row : a));
    changed();
    return row;
  } catch (err) {
    state.activities = state.activities.filter((a) => a !== temp);
    changed();
    toast(`Couldn't save that (${errorText(err)}). Check your connection and try again.`, { error: true });
    return null;
  }
}

// A plain set of pull-ups, chin-ups etc. from the buttons at the bottom.
export async function logSet(type, amount, localDate = state.day) {
  amount = Math.round(Number(amount));
  if (!Number.isFinite(amount) || amount < 1) return;
  const row = await addEntry({ type, amount, localDate });
  if (row) {
    toast(`Logged ${plural(amount, ACTIVITIES[type].one)}`, {
      action: 'Undo',
      onAction: () => deleteEntry(row.id, { undoing: true }),
    });
  }
}

export async function deleteEntry(id, { undoing = false } = {}) {
  const row = state.activities.find((a) => a.id === id);
  if (!row || row.pending) return;

  state.activities = state.activities.filter((a) => a.id !== id);
  changed();

  try {
    await state.store.deleteActivity(id);
    if (undoing) {
      toast(`Removed that ${describe(row)}`);
    } else {
      toast(`Deleted your ${describe(row)}`, {
        action: 'Undo',
        onAction: () =>
          addEntry({ type: row.type, amount: row.amount, pbAttempt: row.pbAttempt, localDate: row.localDate }),
      });
    }
  } catch (err) {
    state.activities.push(row);
    changed();
    toast(`Couldn't delete that (${errorText(err)}).`, { error: true });
  }
}
