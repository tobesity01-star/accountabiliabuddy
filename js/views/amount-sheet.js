// The "how many?" sheet, used for odd-sized sets and for max-set attempts.
import { $ } from '../ui.js';
import { plural } from '../format.js';

const MAX = 200;
let onLog = null;

function amount() {
  return Math.min(MAX, Math.max(1, Math.round(Number($('#custom-amount').value) || 0)));
}

function syncLabel() {
  $('#custom-submit').textContent = `Log ${plural(amount(), 'pull-up')}`;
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

export function openAmountSheet({ title, note = '', start = 12, pen, onLog: callback }) {
  const dialog = $('#custom-dialog');
  $('#custom-heading').textContent = title;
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
