// The "how many?" sheet, used for odd-sized sets and for max-set attempts.
import { $ } from '../ui.js';
import { plural } from '../format.js';

const MAX = 200;
let onLog = null;
let noun = 'pull-up';

function amount() {
  return Math.min(MAX, Math.max(1, Math.round(Number($('#custom-amount').value) || 0)));
}

function syncLabel() {
  $('#custom-submit').textContent = `Log ${plural(amount(), noun)}`;
}

export function initAmountSheet() {
  const dialog = $('#custom-dialog');
  const input = $('#custom-amount');

  input.addEventListener('input', syncLabel);
  for (const step of dialog.querySelectorAll('[data-step]')) {
    step.addEventListener('click', () => {
      input.value = Math.min(MAX, Math.max(1, (Number(input.value) || 0) + Number(step.dataset.step)));
      syncLabel();
    });
  }
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'log' && onLog) onLog(amount());
    onLog = null;
  });
}

// `noun` is the singular word for what's being counted, e.g. 'chin-up'.
export function openAmountSheet({ title, noun: word = 'pull-up', note = '', start = 12, pen, onLog: callback }) {
  const dialog = $('#custom-dialog');
  noun = word;
  $('#custom-heading').textContent = title;
  $('#custom-amount').setAttribute('aria-label', `${word[0].toUpperCase()}${word.slice(1)}s in this set`);
  $('#custom-note').textContent = note;
  $('#custom-note').hidden = !note;
  $('#custom-amount').value = start;
  dialog.style.setProperty('--pen', pen);
  onLog = callback;
  syncLabel();
  dialog.returnValue = '';
  dialog.showModal();
  $('#custom-amount').select();
}
