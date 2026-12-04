// Small DOM helpers shared by every screen.

export const $ = (selector) => document.querySelector(selector);

export const SVG_NS = 'http://www.w3.org/2000/svg';

// h('p', { class: 'x', onclick: fn }, 'text', child) builds an element.
export function h(tag, props = {}, ...children) {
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

// Phones only allow vibration after you've touched the page at least once.
export function buzz(pattern) {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate?.(pattern);
}

export function errorText(err) {
  return err?.message || String(err);
}

let toastTimer = null;

export function toast(message, { action, onAction, error = false } = {}) {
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

// A row in one of the "who did what, when" lists.
export function entryRow({ pen, when, whenISO, who, value, tag, pending, onDelete, deleteLabel }) {
  return h(
    'li',
    { class: `set${pending ? ' is-pending' : ''}`, style: `--pen: ${pen}` },
    h('time', { datetime: whenISO }, when),
    h('span', { class: 'set-who' }, who, tag ? h('span', { class: 'set-tag' }, tag) : null),
    h('span', { class: 'set-amount' }, value),
    onDelete
      ? h('button', { type: 'button', class: 'set-delete', 'aria-label': deleteLabel, onclick: onDelete }, '×')
      : h('span'),
  );
}
