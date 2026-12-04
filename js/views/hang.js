// The Hang tab: a dead hang timer built for someone whose hands are on a bar.
// Start, get on the bar during the countdown, then tap anywhere once you drop.
import { state, penOf, nameOf, lanes } from '../state.js';
import { RECORDS } from '../activities.js';
import { $, h, toast, entryRow, buzz } from '../ui.js';
import { formatHang } from '../format.js';
import { formatTime, formatShortDay } from '../dates.js';
import { personalBest, setsNewRecord } from '../stats.js';
import { addEntry, deleteEntry } from '../actions.js';

const HANG = RECORDS.dead_hang;
const SETTINGS_KEY = 'accountabiliabuddy-hang-settings';
const COUNTDOWNS = [0, 3, 5, 10];
const MIN_SAVE_SECONDS = 1;
const EARLIER_SHOWN = 10;

const settings = loadSettings();

const timer = {
  phase: 'idle', // idle | countdown | hanging | done
  countdownEnd: 0,
  startAt: 0,
  stoppedAt: 0,
  elapsed: 0,
  frame: 0,
  backup: 0, // interval that keeps ticking if the browser slows animation frames
  shownCount: null,
  pb: null, // your record in seconds when this hang started, or null
  passedPb: false,
  wakeLock: null,
};

// ---------------------------------------------------------------------------
// Settings (countdown length, beeps) are per phone, so they live in the browser.
// ---------------------------------------------------------------------------

function loadSettings() {
  const defaults = { countdown: 5, beeps: true };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return defaults;
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Not saved; the choice still applies until the app closes.
  }
}

// ---------------------------------------------------------------------------
// Sound and keeping the screen on
// ---------------------------------------------------------------------------

let audio = null;

// Phones only allow sound after a tap, so this runs on the Start tap.
function unlockAudio() {
  if (!settings.beeps) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch {
    audio = null;
  }
}

function beep(frequency, ms, delay = 0) {
  if (!settings.beeps || !audio) return;
  try {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const t = audio.currentTime + delay;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.05);
  } catch {
    // No sound this time; the timer still works.
  }
}

async function keepScreenOn() {
  try {
    timer.wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
  } catch {
    timer.wakeLock = null;
  }
}

function letScreenSleep() {
  timer.wakeLock?.release?.().catch(() => {});
  timer.wakeLock = null;
}

// ---------------------------------------------------------------------------
// The timer
// ---------------------------------------------------------------------------

function overlayText({ phase, clock, pb, hint }) {
  if (phase != null) $('#hang-phase').textContent = phase;
  if (clock != null) $('#hang-clock').textContent = clock;
  if (pb != null) $('#hang-pb-text').textContent = pb;
  if (hint != null) {
    $('#hang-hint').textContent = hint;
    $('#hang-hint').hidden = !hint;
  }
}

function startHang() {
  unlockAudio();
  timer.pb = personalBest(state.activities, state.user.id, HANG.counts)?.amount ?? null;
  timer.passedPb = false;
  timer.elapsed = 0;
  timer.shownCount = null;

  const overlay = $('#hang-overlay');
  overlay.style.setProperty('--pen', penOf(state.user.id));
  overlay.hidden = false;
  overlay.focus();
  document.body.classList.add('is-hanging');
  $('#hang-actions').hidden = true;
  $('#hang-cancel').hidden = false;
  $('#hang-pb-fill').style.width = '0%';
  overlayText({
    phase: 'Get on the bar',
    pb: timer.pb == null ? 'No dead hang PB yet. This one sets it.' : `PB to beat: ${formatHang(timer.pb)}`,
    hint: 'The timer starts on the long beep',
  });
  keepScreenOn();
  clearInterval(timer.backup);
  timer.backup = setInterval(tick, 200);

  if (settings.countdown > 0) {
    timer.phase = 'countdown';
    timer.countdownEnd = Date.now() + settings.countdown * 1000;
  } else {
    beginHanging(Date.now());
  }
  tick();
}

function beginHanging(at) {
  timer.phase = 'hanging';
  timer.startAt = at;
  beep(990, 400);
  buzz(200);
  $('#hang-cancel').hidden = true;
  overlayText({ phase: 'Hang', hint: 'Tap anywhere when you let go' });
}

function tick() {
  cancelAnimationFrame(timer.frame);
  const now = Date.now();

  if (timer.phase === 'countdown') {
    const left = Math.ceil((timer.countdownEnd - now) / 1000);
    if (left <= 0) {
      beginHanging(timer.countdownEnd);
    } else if (left !== timer.shownCount) {
      timer.shownCount = left;
      overlayText({ clock: String(left) });
      beep(660, 120);
    }
  }

  if (timer.phase === 'hanging') {
    timer.elapsed = (now - timer.startAt) / 1000;
    overlayText({ clock: formatHang(timer.elapsed) });
    showPbProgress();
  }

  if (timer.phase === 'countdown' || timer.phase === 'hanging') {
    timer.frame = requestAnimationFrame(tick);
  }
}

function showPbProgress() {
  if (timer.pb == null) return;
  $('#hang-pb-fill').style.width = `${Math.min(1, timer.elapsed / timer.pb) * 100}%`;

  if (!timer.passedPb && timer.elapsed > timer.pb) {
    timer.passedPb = true;
    overlayText({ phase: 'New PB. Keep going' });
    beep(880, 120);
    beep(1175, 120, 0.14);
    beep(1568, 300, 0.28);
    buzz([80, 60, 80]);
  }
  overlayText({
    pb: timer.passedPb
      ? `New PB. Old best ${formatHang(timer.pb)}`
      : `${formatHang(timer.pb - timer.elapsed)} to beat your PB of ${formatHang(timer.pb)}`,
  });
}

function stopHang() {
  timer.elapsed = Math.round(((Date.now() - timer.startAt) / 1000) * 10) / 10;
  timer.phase = 'done';
  timer.stoppedAt = Date.now();
  cancelAnimationFrame(timer.frame);
  clearInterval(timer.backup);
  letScreenSleep();
  beep(440, 180);

  const tooShort = timer.elapsed < MIN_SAVE_SECONDS;
  const isPb = !tooShort && (timer.pb == null || timer.elapsed > timer.pb);
  let pbText = '';
  if (!tooShort && timer.pb != null) {
    pbText = isPb
      ? `${formatHang(timer.elapsed - timer.pb)} longer than your old best of ${formatHang(timer.pb)}`
      : `Your PB is ${formatHang(timer.pb)}`;
  }

  overlayText({
    phase: tooShort ? 'Too short to save' : isPb ? 'New PB' : 'Hang time',
    clock: formatHang(timer.elapsed),
    pb: pbText,
    hint: '',
  });
  $('#hang-save').hidden = tooShort;
  $('#hang-actions').hidden = false;
}

function closeOverlay() {
  timer.phase = 'idle';
  cancelAnimationFrame(timer.frame);
  clearInterval(timer.backup);
  letScreenSleep();
  $('#hang-overlay').hidden = true;
  document.body.classList.remove('is-hanging');
}

// The tap that stopped the timer shouldn't also press Save or Discard.
const tooSoonAfterStop = () => Date.now() - timer.stoppedAt < 400;

async function saveHang(seconds) {
  const row = await addEntry({ type: 'dead_hang', amount: seconds });
  if (!row) return;
  const { isRecord } = setsNewRecord(state.activities, row, HANG.counts);
  toast(isRecord ? `New dead hang PB: ${formatHang(seconds)}` : `Saved a ${formatHang(seconds)} hang`, {
    action: 'Undo',
    onAction: () => deleteEntry(row.id, { undoing: true }),
  });
}

// ---------------------------------------------------------------------------
// Typing in a hang timed some other way
// ---------------------------------------------------------------------------

function openManualEntry() {
  const dialog = $('#hang-entry-dialog');
  $('#hang-entry-form').reset();
  dialog.style.setProperty('--pen', penOf(state.user.id));
  dialog.returnValue = '';
  dialog.showModal();
}

function onManualEntryClosed() {
  const dialog = $('#hang-entry-dialog');
  if (dialog.returnValue !== 'save') return;
  const fields = $('#hang-entry-form').elements;
  const minutes = Number(fields.namedItem('minutes').value) || 0;
  const seconds = Number(fields.namedItem('seconds').value) || 0;
  const total = Math.round((minutes * 60 + seconds) * 10) / 10;
  if (total < MIN_SAVE_SECONDS) {
    toast('Enter a hang of at least 1 second.', { error: true });
    return;
  }
  saveHang(total);
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export function initHang() {
  $('#countdown-choice').replaceChildren(
    ...COUNTDOWNS.map((n) =>
      h(
        'button',
        {
          type: 'button',
          'data-countdown': n,
          'aria-pressed': String(settings.countdown === n),
          onclick: () => {
            settings.countdown = n;
            saveSettings();
            renderHang();
          },
        },
        n === 0 ? 'Off' : `${n}s`,
      ),
    ),
  );

  const beeps = $('#hang-beeps');
  beeps.checked = settings.beeps;
  beeps.addEventListener('change', () => {
    settings.beeps = beeps.checked;
    saveSettings();
  });

  $('#hang-start').addEventListener('click', startHang);
  $('#hang-cancel').addEventListener('click', closeOverlay);
  $('#hang-discard').addEventListener('click', () => {
    if (!tooSoonAfterStop()) closeOverlay();
  });
  $('#hang-save').addEventListener('click', () => {
    if (tooSoonAfterStop()) return;
    const seconds = timer.elapsed;
    closeOverlay();
    saveHang(seconds);
  });

  // pointerdown rather than click: it fires the instant you touch, so the time
  // is as close as possible to when you let go of the bar.
  $('#hang-overlay').addEventListener('pointerdown', (event) => {
    if (timer.phase !== 'hanging' || Date.now() - timer.startAt < 500) return;
    event.preventDefault();
    stopHang();
  });
  document.addEventListener('keydown', (event) => {
    if (timer.phase === 'hanging' && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      stopHang();
    }
  });

  // Phones pause animation and drop the screen lock when the app is hidden.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || (timer.phase !== 'countdown' && timer.phase !== 'hanging')) return;
    keepScreenOn();
    tick();
  });

  $('#hang-manual').addEventListener('click', openManualEntry);
  $('#hang-entry-dialog').addEventListener('close', onManualEntryClosed);
}

export function renderHang() {
  const people = lanes();
  const myPen = penOf(state.user.id);

  $('#hang-start').style.setProperty('--pen', myPen);
  $('#hang-start-note').textContent =
    settings.countdown > 0 ? `${settings.countdown} second countdown` : 'Starts straight away';
  for (const button of document.querySelectorAll('[data-countdown]')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.countdown) === settings.countdown));
  }

  $('#hang-records').replaceChildren(
    ...people.map((m) => {
      const best = personalBest(state.activities, m.id, HANG.counts);
      return h(
        'div',
        { class: 'hang-record', style: `--pen: ${penOf(m.id)}` },
        h('p', { class: 'hang-record-who' }, m.id === state.user.id ? 'Your PB' : `${m.name}'s PB`),
        h('p', { class: 'hang-record-time' }, best ? formatHang(best.amount) : 'None yet'),
      );
    }),
  );

  const hangs = state.activities
    .filter((a) => a.type === 'dead_hang')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const todays = hangs.filter((a) => a.localDate === state.day);
  const earlier = hangs.filter((a) => a.localDate !== state.day).slice(0, EARLIER_SHOWN);

  const row = (a, when) =>
    entryRow({
      pen: penOf(a.userId),
      when,
      whenISO: a.createdAt,
      who: nameOf(a.userId),
      value: formatHang(a.amount),
      pending: a.pending,
      onDelete: a.userId === state.user.id && !a.pending ? () => deleteEntry(a.id) : null,
      deleteLabel: `Delete your ${formatHang(a.amount)} hang`,
    });

  $('#hang-today').replaceChildren(...todays.map((a) => row(a, formatTime(a.createdAt))));
  $('#hang-today-empty').hidden = todays.length > 0;
  $('#hang-earlier').replaceChildren(...earlier.map((a) => row(a, formatShortDay(a.localDate))));
  $('#hang-earlier-section').hidden = earlier.length === 0;
}
