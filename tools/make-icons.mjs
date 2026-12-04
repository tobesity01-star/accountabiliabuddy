// Draws the app icon (a tally gate: four blue strokes, one red slash) and
// writes the PNGs into icons/. No dependencies: run `node tools/make-icons.mjs`.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');

const BOARD = [246, 248, 249];
const BLUE = [28, 79, 208];
const RED = [207, 42, 60];

// Strokes in a 0..1 box: [x1, y1, x2, y2, colour].
const STROKES = [
  [0.3, 0.235, 0.295, 0.765, BLUE],
  [0.415, 0.225, 0.42, 0.77, BLUE],
  [0.53, 0.235, 0.525, 0.765, BLUE],
  [0.645, 0.23, 0.65, 0.76, BLUE],
  [0.2, 0.665, 0.765, 0.33, RED],
];
const WIDTH = 0.062;

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function draw(size, scale) {
  const px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let [r, g, b] = BOARD;
      // Map pixel centre into the 0..1 box, shrunk around the middle by `scale`.
      const u = ((x + 0.5) / size - 0.5) / scale + 0.5;
      const v = ((y + 0.5) / size - 0.5) / scale + 0.5;
      for (const [x1, y1, x2, y2, colour] of STROKES) {
        const d = distToSegment(u, v, x1, y1, x2, y2) * size * scale;
        const coverage = Math.max(0, Math.min(1, (WIDTH * size * scale) / 2 + 0.5 - d));
        if (coverage > 0) {
          r += (colour[0] - r) * coverage;
          g += (colour[1] - g) * coverage;
          b += (colour[2] - b) * coverage;
        }
      }
      const i = (y * size + x) * 4;
      px[i] = Math.round(r);
      px[i + 1] = Math.round(g);
      px[i + 2] = Math.round(b);
      px[i + 3] = 255;
    }
  }
  return px;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // no filter
    Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
const icons = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['icon-maskable-512.png', 512, 0.78], // keeps the gate inside Android's safe zone
  ['apple-touch-icon.png', 180, 0.92],
];
for (const [file, size, scale] of icons) {
  writeFileSync(join(OUT, file), png(size, draw(size, scale)));
  console.log(`wrote icons/${file}`);
}
