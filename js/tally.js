// Draws a day's reps as whiteboard tally marks: gates of five, five gates to a
// row. Marks still needed to reach the goal are drawn faintly, so the board
// always shows what's left.

const GATE_W = 30;
const GATE_H = 36;
const GAP_X = 8;
const GAP_Y = 10;
const PER_ROW = 5;
const SVG_NS = 'http://www.w3.org/2000/svg';

// Same jitter for the same mark every time, so marks don't wobble on redraw.
function wobble(i, salt) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function strokePath(index) {
  const gate = Math.floor(index / 5);
  const inGate = index % 5;
  const ox = (gate % PER_ROW) * (GATE_W + GAP_X);
  const oy = Math.floor(gate / PER_ROW) * (GATE_H + GAP_Y);
  const j = (salt, amt) => wobble(index, salt) * amt;

  if (inGate < 4) {
    const x = ox + 4 + inGate * 6.5;
    const x1 = x + j(1, 0.9);
    const y1 = oy + 3 + j(2, 1.6);
    const x2 = x + j(3, 1.4);
    const y2 = oy + GATE_H - 3 + j(4, 1.6);
    const cx = (x1 + x2) / 2 + j(5, 1.2);
    const cy = (y1 + y2) / 2;
    return `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  const x1 = ox + j(6, 1.2);
  const y1 = oy + GATE_H - 8 + j(7, 2);
  const x2 = ox + GATE_W + j(8, 1.2);
  const y2 = oy + 8 + j(9, 2);
  const cx = (x1 + x2) / 2 + j(10, 1.5);
  const cy = (y1 + y2) / 2 + j(11, 2);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function tallySize(marks) {
  const gates = Math.max(1, Math.ceil(marks / 5));
  const rows = Math.ceil(gates / PER_ROW);
  const cols = Math.min(gates, PER_ROW);
  return {
    width: cols * GATE_W + (cols - 1) * GAP_X,
    height: rows * GATE_H + (rows - 1) * GAP_Y,
  };
}

// `previous` is the count last drawn, so only the new marks animate in.
export function renderTally(svg, { count, goal, previous = count, label }) {
  const marks = Math.max(count, goal);
  const { width, height } = tallySize(marks);
  svg.setAttribute('viewBox', `-2 -2 ${width + 4} ${height + 4}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.replaceChildren();

  for (let i = 0; i < marks; i++) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', strokePath(i));
    if (i >= count) {
      path.setAttribute('class', 'mark mark-todo');
    } else if (i >= previous) {
      path.setAttribute('class', 'mark mark-new');
      path.setAttribute('pathLength', '1');
      path.style.animationDelay = `${Math.min(i - previous, 30) * 35}ms`;
    } else {
      path.setAttribute('class', 'mark');
    }
    svg.append(path);
  }
}
