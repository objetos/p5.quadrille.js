#!/usr/bin/env node
/**
 * @file The library browser pick/recordPlacement probe — `node tools/pick-probe.mjs`.
 * @module tools/pick-probe
 * @license GPL-3.0-only
 *
 * The library's one browser gate for 3.6.3: fresh `dist/p5.quadrille.js`
 * against the local p5 2.4.0, served with `charset=utf-8`, driven with real
 * pointer events. It checks the groups the picking spec names:
 *
 *   1. auto-capture under a moved camera, rotation and both origins;
 *   2. the snapshot surviving a camera change and a push/pop;
 *   3. `pixelDensity(2)` with the logical-size precondition;
 *   4. FBO and p5.Graphics capture exclusion, `recordPlacement()` warn/no-op, and
 *      cellLength isolation;
 *   5. an FBO-textured face with `recordPlacement()`, `isValid` and min `distance`;
 *   6. the mouse getters, clone, the two-function p5 namespace, the version
 *      stamps and the UTF-8 chess symbols;
 *   7. P2D auto-capture under translate/rotate/scale and both origins, with
 *      the `valid` field, unclamped indices, `undefined` failures, a real
 *      pointer, pixelDensity(2), a p5.Graphics draw and recordPlacement().
 *
 * Run `npm run build` first. The transport is the shared one under
 * `tools/docs/node_modules/@nakednous/scholion` — Chromium headless, one CDP
 * session, extensions off. Exit 1 on any failed check.
 */

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { launch, sleep } from './docs/node_modules/@nakednous/scholion/src/probe.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const P5 = join(root, 'node_modules/p5/lib/p5.js');
const BUNDLE = join(root, 'dist/p5.quadrille.js');

// ── The page scaffold ───────────────────────────────────────────────────────

const COMMON = `
window.__before = new Set(Object.keys(p5.prototype));`;

const AFTER_ADDON = `
window.__addon = Object.keys(p5.prototype).filter((k) => !window.__before.has(k)).sort();
window.__versions = { p5: p5.prototype.VERSION, q: Quadrille.VERSION };
window.__warnings = [];
const __warn = console.warn.bind(console);
console.warn = (...args) => { window.__warnings.push(args.join(' ')); __warn(...args); };
window.__point = (x, y) => {
  // A transparent fixed target only aims the shared probe's CDP click at a
  // canvas pixel: the browser dispatches real pointer events at those client
  // coordinates, and p5 listens for them on window (mouseX/mouseY are set).
  const canvas = document.querySelector('canvas');
  const rect = canvas.getBoundingClientRect();
  let dot = document.getElementById('probe-point');
  if (!dot) {
    dot = document.createElement('div');
    dot.id = 'probe-point';
    dot.style.cssText = 'position:fixed;width:4px;height:4px;z-index:2147483647;background:transparent;';
    document.body.appendChild(dot);
  }
  dot.style.left = (rect.left + x - 2) + 'px';
  dot.style.top = (rect.top + y - 2) + 'px';
};
window.__boardState = () => {
  const b = window.__board;
  const pl = b._placement;
  return pl ? {
    kind: pl.kind,
    cell: pl.cellLength,
    eye: pl.kind === 'webgl' ? [pl.ex, pl.ey, pl.ez] : null,
    inv: pl.inv === undefined ? 'lazy' : pl.inv === null ? 'null' : 'matrix',
    placement: true
  } : { placement: false };
};`;

function page(title, body) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title>
<style>html,body{margin:0;background:#111;overflow:hidden}canvas{display:block}</style></head>
<body>
<script src="/p5.js"></script>
<script>${COMMON}</script>
<script src="/p5.quadrille.js"></script>
<script>${AFTER_ADDON}
${body}
</script>
</body></html>`;
}

// ── The cases ───────────────────────────────────────────────────────────────

function autoPage(origin) {
  return page(`pick auto-capture (${origin})`, `
Quadrille.cellLength = 40;
const CELL = 40;
const ORIGIN = '${origin}';
let board;

function setup() {
  createCanvas(480, 480, WEBGL);
  pixelDensity(1);
  board = createQuadrille(4, 4);
  window.__board = board;
  noLoop();
}

function draw() {
  background('#0b1021');
  const origin = ORIGIN === 'center' ? CENTER : CORNER;
  camera(40, -30, 980, 0, 0, 0, 0, 1, 0);
  push();
  rotateX(-0.2);
  rotateY(0.25);
  drawQuadrille(board, { origin, cellLength: CELL });
  push();
  if (origin === CORNER) translate(-width / 2, -height / 2);
  const pixels = [];
  for (let row = 0; row < board.height; row++) {
    for (let col = 0; col < board.width; col++) {
      const v = worldToScreen((col + 0.5) * CELL, (row + 0.5) * CELL, 0);
      pixels.push({ row, col, x: v.x, y: v.y });
    }
  }
  pop();
  pop();
  window.__pixels = pixels;
  window.__state = window.__boardState();
  window.__frame = (window.__frame ?? 0) + 1;
}`);
}

function snapshotPage() {
  return page('pick snapshot', `
Quadrille.cellLength = 40;
const CELL = 40;
let board;

function setup() {
  createCanvas(480, 480, WEBGL);
  pixelDensity(1);
  board = createQuadrille(4, 4);
  window.__board = board;
  noLoop();
}

function draw() {
  background('#0b1021');
  const phase = window.__phase ?? 0;
  if (phase === 0) {
    camera(40, -30, 980, 0, 0, 0, 0, 1, 0);
    push();
    rotateY(0.3);
    drawQuadrille(board, { origin: CORNER, cellLength: CELL });
    push();
    translate(-width / 2, -height / 2);
    const v = worldToScreen((1 + 0.5) * CELL, (2 + 0.5) * CELL, 0);
    window.__old = { x: v.x, y: v.y, row: 2, col: 1 };
    pop();
    window.__captured = board._placement;
    window.__twin = board.clone();
    window.__eyeOld = [board._placement.ex, board._placement.ey, board._placement.ez];
    pop(); // restores the model matrix: the snapshot must survive
    window.__afterPop = board.pick(window.__old.x, window.__old.y);
    camera(180, -120, 700, 0, 0, 0, 0, 1, 0);
    window.__liveEye = [
      p5.instance._renderer.states.curCamera.eyeX,
      p5.instance._renderer.states.curCamera.eyeY,
      p5.instance._renderer.states.curCamera.eyeZ
    ];
    window.__afterCamera = board.pick(window.__old.x, window.__old.y);
    window.__eyeAfterCamera = [board._placement.ex, board._placement.ey, board._placement.ez];
    window.__shared = window.__twin._placement === window.__captured;
  } else {
    drawQuadrille(board, { origin: CORNER, cellLength: CELL });
    window.__newPlacement = board._placement;
    window.__newEye = [board._placement.ex, board._placement.ey, board._placement.ez];
    window.__newOld = board.pick(window.__old.x, window.__old.y);
    push();
    translate(-width / 2, -height / 2);
    const v = worldToScreen((1 + 0.5) * CELL, (2 + 0.5) * CELL, 0);
    window.__newHit = board.pick(v.x, v.y);
    pop();
    window.__recaptured = board._placement !== window.__captured;
    window.__twinKept = window.__twin._placement === window.__captured;
    window.__twinHit = window.__twin.pick(window.__old.x, window.__old.y);
  }
  window.__frame = (window.__frame ?? 0) + 1;
}`);
}

function densityPage() {
  return page('pick pixelDensity(2)', `
Quadrille.cellLength = 40;
const CELL = 40;
let board;

function setup() {
  createCanvas(400, 400, WEBGL);
  pixelDensity(2);
  board = createQuadrille(4, 4);
  window.__board = board;
  noLoop();
}

function draw() {
  background('#0b1021');
  drawQuadrille(board, { origin: CORNER, cellLength: CELL });
  const canvas = document.querySelector('canvas');
  push();
  translate(-width / 2, -height / 2);
  const pixels = [];
  for (let row = 0; row < board.height; row++) {
    for (let col = 0; col < board.width; col++) {
      const v = worldToScreen((col + 0.5) * CELL, (row + 0.5) * CELL, 0);
      pixels.push({ row, col, x: v.x, y: v.y });
    }
  }
  pop();
  window.__pixels = pixels;
  window.__screen = {
    density: pixelDensity(),
    w: width,
    h: height,
    buffer: [canvas.width, canvas.height],
    css: [canvas.clientWidth, canvas.clientHeight]
  };
  window.__state = window.__boardState();
  window.__frame = (window.__frame ?? 0) + 1;
}`);
}

function exclusionPage() {
  return page('pick record placement exclusion', `
Quadrille.cellLength = 40;
const CELL = 40;
let board, pg, fbo;

function setup() {
  createCanvas(480, 480, WEBGL);
  pixelDensity(1);
  board = createQuadrille(4, 4);
  window.__board = board;
  pg = createGraphics(4 * 20, 4 * 20, WEBGL);
  fbo = createFramebuffer({ width: 4 * 20, height: 4 * 20, density: 1 });
  noLoop();
}

function draw() {
  background('#0b1021');
  drawQuadrille(board, { origin: CORNER, cellLength: 40 });
  const placed = board._placement;
  push();
  translate(-width / 2, -height / 2);
  const v = worldToScreen((1 + 0.5) * 40, (2 + 0.5) * 40, 0);
  pop();
  const pixel = { x: v.x, y: v.y };
  window.__main = {
    cell: placed.cellLength,
    pick: board.pick(pixel.x, pixel.y)
  };

  // p5.Graphics draw: another renderer, never the main placement
  const warnings = window.__warnings.length;
  drawQuadrille(board, { graphics: pg, cellLength: 20, origin: CORNER });
  window.__afterPg = {
    same: board._placement === placed,
    cell: board._placement.cellLength,
    live: board._cellLength,
    pick: board.pick(pixel.x, pixel.y),
    warned: window.__warnings.length - warnings
  };

  // active FBO draw: same renderer, an active framebuffer — also excluded
  fbo.begin();
  drawQuadrille(board, { origin: CORNER, cellLength: 30 });
  window.__inFbo = {
    same: board._placement === placed,
    cell: board._placement.cellLength,
    live: board._cellLength,
    active: p5.instance._renderer.activeFramebuffer() !== null
  };
  const before = window.__warnings.length;
  const returnedThis = board.recordPlacement() === board;
  window.__fboRecord = {
    same: board._placement === placed,
    returnedThis,
    warns: window.__warnings.slice(before)
  };
  fbo.end();
  window.__afterFbo = {
    same: board._placement === placed,
    active: p5.instance._renderer.activeFramebuffer(),
    pick: board.pick(pixel.x, pixel.y)
  };

  // after the FBO draw the live _cellLength is 30: recordPlacement() captures that
  board.recordPlacement();
  window.__recapture = {
    changed: board._placement !== placed,
    cell: board._placement.cellLength
  };
  window.__pixel = pixel;
  window.__frame = (window.__frame ?? 0) + 1;
}`);
}

function facePage() {
  return page('pick FBO face', `
Quadrille.cellLength = 40;
const CELL = 40;
const SIDE = 4 * CELL;
let board, far, fbo;

function setup() {
  createCanvas(480, 480, WEBGL);
  pixelDensity(1);
  board = createQuadrille(4, 4);
  window.__board = board;
  fbo = createFramebuffer({ width: SIDE, height: SIDE, density: 1 });
  noLoop();
}

function draw() {
  background('#0b1021');
  // the board is painted only into the FBO: its own camera, its own frame
  fbo.begin();
  background('#132');
  drawQuadrille(board, { origin: CORNER, cellLength: CELL });
  fbo.end();
  window.__beforeRecord = {
    placement: board._placement,
    pick: board.pick(100, 100),
    row: board.mouseRow,
    col: board.mouseCol
  };
  far = board.clone();
  window.__far = far;

  const placeFace = (q, z) => {
    push();
    rotateX(-0.15);
    rotateY(0.2);
    translate(0, 0, z);
    texture(fbo);
    push();
    translate(-SIDE / 2, -SIDE / 2);
    q.recordPlacement();
    const v = worldToScreen((2 + 0.5) * CELL, (1 + 0.5) * CELL, 0);
    const out = worldToScreen(-20, -20, 0);
    q.__pixel = { x: v.x, y: v.y };
    q.__out = { x: out.x, y: out.y };
    pop();
    plane(SIDE, SIDE);
    pop();
  };
  placeFace(board, 0);
  placeFace(far, -240);

  const nearSelf = board.pick(board.__pixel.x, board.__pixel.y);
  const farSelf = far.pick(far.__pixel.x, far.__pixel.y);
  const nearAtNear = board.pick(board.__pixel.x, board.__pixel.y);
  const farAtNear = far.pick(board.__pixel.x, board.__pixel.y);
  const outHit = board.pick(board.__out.x, board.__out.y);
  const candidates = [board, far].map((q) => {
    const h = q.pick(board.__pixel.x, board.__pixel.y);
    return h && q.isValid(h.row, h.col) ? { which: q === board ? 'near' : 'far', ...h } : null;
  }).filter(Boolean).sort((a, b) => a.distance - b.distance);

  window.__face = {
    nearSelf,
    farSelf,
    nearAtNear,
    farAtNear,
    outHit,
    outValid: outHit ? board.isValid(outHit.row, outHit.col) : null,
    candidates,
    nearCell: board._placement.cellLength,
    farCell: far._placement.cellLength,
    separate: board._placement !== far._placement,
    nearPixel: board.__pixel,
    farPixel: far.__pixel
  };
  window.__state = window.__boardState();
  window.__frame = (window.__frame ?? 0) + 1;
}`);
}

function p2dPage() {
  return page('pick P2D', `
Quadrille.cellLength = 40;
const CELL = 40;
let board, centered, other, pg;

function setup() {
  createCanvas(480, 480);
  pixelDensity(1);
  board = createQuadrille(4, 4);
  centered = createQuadrille(4, 4);
  other = createQuadrille(4, 4);
  pg = createGraphics(4 * CELL, 4 * CELL);
  window.__board = board;
  noLoop();
}

function draw() {
  window.__before = {
    placement: board._placement,
    pick: board.pick(100, 100),
    row: board.mouseRow,
    col: board.mouseCol,
    graphicsPlacement: other._placement,
    graphicsPick: (() => {
      drawQuadrille(other, { graphics: pg, cellLength: 20 });
      return other.pick(100, 100);
    })()
  };
  background('#0b1021');
  push();
  translate(240, 240);
  rotate(-0.24);
  scale(0.9);
  translate(-2 * CELL, -2 * CELL);
  drawQuadrille(board, { origin: CORNER, cellLength: CELL });
  const pixels = [];
  for (let row = 0; row < board.height; row++) {
    for (let col = 0; col < board.width; col++) {
      const v = worldToScreen(new p5.Vector((col + 0.5) * CELL, (row + 0.5) * CELL, 0));
      pixels.push({ row, col, x: v.x, y: v.y });
    }
  }
  const out = worldToScreen(new p5.Vector(4.5 * CELL, 0.5 * CELL, 0));
  window.__main = {
    kind: board._placement?.kind,
    pixels,
    out: { x: out.x, y: out.y },
    hit: board.pick(pixels[5].x, pixels[5].y),
    outHit: board.pick(out.x, out.y)
  };
  pop();
  drawQuadrille(centered, { origin: CENTER, cellLength: CELL });
  push();
  translate(width / 2, height / 2);
  const c = worldToScreen(new p5.Vector((2 + 0.5) * CELL, (3 + 0.5) * CELL, 0));
  pop();
  window.__centered = { kind: centered._placement?.kind, hit: centered.pick(c.x, c.y) };
  const kept = board._placement;
  drawQuadrille(board, { graphics: pg, cellLength: 20, origin: CORNER });
  window.__graphics = {
    same: board._placement === kept,
    cell: board._placement.cellLength,
    pick: board.pick(pixels[5].x, pixels[5].y)
  };
  window.__frame = (window.__frame ?? 0) + 1;
}`);
}

function p2dDensityPage() {
  return page('pick P2D pixelDensity(2)', `
Quadrille.cellLength = 40;
let board;

function setup() {
  createCanvas(400, 400);
  pixelDensity(2);
  board = createQuadrille(4, 4);
  window.__board = board;
  noLoop();
}

function draw() {
  background('#0b1021');
  push();
  translate(200, 200);
  translate(-80, -80);
  drawQuadrille(board, { origin: CORNER, cellLength: 40 });
  const pixels = [];
  for (let row = 0; row < board.height; row++) {
    for (let col = 0; col < board.width; col++) {
      const v = worldToScreen(new p5.Vector((col + 0.5) * 40, (row + 0.5) * 40, 0));
      pixels.push({ row, col, x: v.x, y: v.y });
    }
  }
  const canvas = document.querySelector('canvas');
  window.__pixels = pixels;
  window.__screen = {
    density: pixelDensity(),
    w: width,
    h: height,
    buffer: [canvas.width, canvas.height],
    css: [canvas.clientWidth, canvas.clientHeight]
  };
  window.__state = window.__boardState();
  pop();
  window.__frame = (window.__frame ?? 0) + 1;
}`);
}

function p2dRecordPage() {
  return page('pick P2D recordPlacement', `
Quadrille.cellLength = 40;
let board;

function setup() {
  createCanvas(480, 480);
  pixelDensity(1);
  board = createQuadrille(4, 4);
  window.__board = board;
  noLoop();
}

function draw() {
  background('#0b1021');
  push();
  translate(40, 40);
  drawQuadrille(board, { origin: CORNER, cellLength: 40 });
  window.__auto = board.pick(100, 100);
  pop();
  const warnings = window.__warnings.length;
  push();
  translate(200, 200);
  rotate(-0.3);
  translate(-80, -80);
  const returnedThis = board.recordPlacement() === board;
  const pixels = [];
  for (let row = 0; row < board.height; row++) {
    for (let col = 0; col < board.width; col++) {
      const v = worldToScreen(new p5.Vector((col + 0.5) * 40, (row + 0.5) * 40, 0));
      pixels.push({ row, col, x: v.x, y: v.y });
    }
  }
  window.__manual = {
    kind: board._placement?.kind,
    returnedThis,
    warns: window.__warnings.slice(warnings),
    hit: board.pick(pixels[5].x, pixels[5].y)
  };
  pop();
  window.__frame = (window.__frame ?? 0) + 1;
}`);
}

// ── Serving ─────────────────────────────────────────────────────────────────

const routes = new Map([
  ['/auto/corner', autoPage('corner')],
  ['/auto/center', autoPage('center')],
  ['/snapshot', snapshotPage()],
  ['/density', densityPage()],
  ['/exclusion', exclusionPage()],
  ['/face', facePage()],
  ['/p2d', p2dPage()],
  ['/p2d/density', p2dDensityPage()],
  ['/p2d/record', p2dRecordPage()]
]);

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const send = (type, body) => {
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  };
  if (url.pathname === '/p5.js') return send('text/javascript; charset=utf-8', readFileSync(P5));
  if (url.pathname === '/p5.quadrille.js') return send('text/javascript; charset=utf-8', readFileSync(BUNDLE));
  if (routes.has(url.pathname)) return send('text/html; charset=utf-8', routes.get(url.pathname));
  res.writeHead(404).end('not found');
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

// ── Checks ──────────────────────────────────────────────────────────────────

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? '✔' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
}
const near = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps;
const cellOf = (hit) => (hit ? [hit.row, hit.col] : null);
const sameCell = (hit, row, col) => !!hit && hit.row === row && hit.col === col;
const sameNumbers = (a, b, eps = 1e-2) => Array.isArray(a) && Array.isArray(b) &&
  a.length === b.length && a.every((v, i) => near(v, b[i], eps));

const consoleErrors = [];
function drainErrors() {
  for (const msg of browser.events.splice(0)) {
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      consoleErrors.push(d.exception?.description ?? d.text);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
  }
}

const browser = await launch({ flags: ['--disable-gpu', '--hide-scrollbars'], profilePrefix: 'p5q-pick-', width: 900, height: 760 });

async function open(path, name) {
  drainErrors();
  await browser.navigate(`${base}${path}`);
  await browser.waitFor('window.__frame >= 1', `${name} first frame`);
  await sleep(80);
  const versions = await browser.evaluate('({ addon: window.__addon, versions: window.__versions, glyph: Quadrille.chessSymbols.get("K"), protoPick: typeof p5.prototype.pick, protoRecord: typeof p5.prototype.recordPlacement, ownPick: typeof Quadrille.prototype.pick, ownRecord: typeof Quadrille.prototype.recordPlacement, protoPlace: typeof p5.prototype.place, ownPlace: typeof Quadrille.prototype.place })');
  return versions;
}

async function pointerAt(x, y) {
  await browser.evaluate(`window.__point(${x}, ${y})`);
  await browser.click('#probe-point');
  await sleep(150);
}

try {
  // ── 1 · auto-capture: moved camera, rotation, both origins ────────────────
  for (const origin of ['corner', 'center']) {
    const v = await open(`/auto/${origin}`, `auto ${origin}`);
    check(`auto-capture (${origin}): the p5 namespace gains exactly the two addon functions`,
      JSON.stringify(v.addon) === JSON.stringify(['createQuadrille', 'drawQuadrille']) &&
      v.protoPick === 'undefined' && v.protoRecord === 'undefined' &&
      v.ownPick === 'function' && v.ownRecord === 'function' &&
      v.protoPlace === 'undefined' && v.ownPlace === 'undefined',
      `added ${v.addon.join(', ')}`);
    check(`auto-capture (${origin}): p5 2.4.0, Quadrille 3.6.3, UTF-8 chess symbols`,
      v.versions.p5 === '2.4.0' && v.versions.q === '3.6.3' && v.glyph === '♔',
      `p5 ${v.versions.p5}, Quadrille ${v.versions.q}`);

    const state = await browser.evaluate('window.__state');
    check(`auto-capture (${origin}): placement carries the captured cellLength and camera eye`,
      state.placement && state.cell === 40 && sameNumbers(state.eye, [40, -30, 980]),
      `cell ${state.cell}, eye ${state.eye?.map((n) => +n.toFixed(1)).join(', ')}`);

    const rows = await browser.evaluate(`window.__pixels.map(({ row, col, x, y }) => {
      const b = window.__board;
      const hit = b.pick(x, y);
      return { row, col, x, y, hit: hit && { row: hit.row, col: hit.col, d: hit.distance, valid: hit.valid, isValid: b.isValid(hit.row, hit.col) } };
    })`);
    const bad = rows.filter((r) => !r.hit || r.hit.row !== r.row || r.hit.col !== r.col || !r.hit.valid || r.hit.valid !== r.hit.isValid || !Number.isFinite(r.hit.d));
    check(`auto-capture (${origin}): every forward-projected cell center picks its own cell, valid matches isValid, finite distance`,
      bad.length === 0, `${rows.length - bad.length}/${rows.length} cells${bad.length ? `; first bad ${JSON.stringify(bad[0])}` : ''}`);

    const target = rows.find((r) => r.row === 2 && r.col === 1) ?? rows[0];
    await pointerAt(target.x, target.y);
    const mouse = await browser.evaluate(`(() => {
      const b = window.__board;
      const hit = b.pick(mouseX, mouseY);
      return { mx: mouseX, my: mouseY, row: b.mouseRow, col: b.mouseCol, hit };
    })()`);
    check(`auto-capture (${origin}): a real pointer event reaches mouseRow/mouseCol and pick`,
      near(mouse.mx, target.x, 1.01) && near(mouse.my, target.y, 1.01) &&
      mouse.row === target.row && mouse.col === target.col && sameCell(mouse.hit, target.row, target.col),
      `mouse (${mouse.mx}, ${mouse.my}) → ${mouse.row}, ${mouse.col}`);

    const clone = await browser.evaluate(`(() => {
      const b = window.__board;
      const twin = b.clone();
      const p = window.__pixels.find((p) => p.row === 1 && p.col === 2);
      const a = b.pick(p.x, p.y);
      const c = twin.pick(p.x, p.y);
      return { shared: twin._placement === b._placement, a, c, row: twin.mouseRow, col: twin.mouseCol };
    })()`);
    check(`auto-capture (${origin}): clone() shares the placement and answers the same pick`,
      clone.shared && clone.a && clone.c &&
      clone.a.row === clone.c.row && clone.a.col === clone.c.col &&
      clone.a.distance === clone.c.distance &&
      clone.row === mouse.row && clone.col === mouse.col,
      `shared ${clone.shared}, pick ${clone.c && `${clone.c.row}, ${clone.c.col}`}`);
    drainErrors();
    check(`auto-capture (${origin}): no console errors`, consoleErrors.length === 0, consoleErrors[0] ?? '');
    consoleErrors.length = 0;
  }

  // ── 2 · snapshot after camera change and push/pop ─────────────────────────
  {
    const v = await open('/snapshot', 'snapshot');
    check('snapshot: p5 2.4.0 and Quadrille 3.6.3',
      v.versions.p5 === '2.4.0' && v.versions.q === '3.6.3');
    const phase0 = await browser.evaluate(`({
      afterPop: window.__afterPop,
      afterCamera: window.__afterCamera,
      eyeOld: window.__eyeOld,
      eyeAfterCamera: window.__eyeAfterCamera,
      liveEye: window.__liveEye,
      shared: window.__shared,
      old: window.__old
    })`);
    check('snapshot: pick survives the model-matrix restore after push/pop',
      sameCell(phase0.afterPop, phase0.old.row, phase0.old.col),
      `hit ${cellOf(phase0.afterPop)} at pixel (${phase0.old.x.toFixed(1)}, ${phase0.old.y.toFixed(1)})`);
    check('snapshot: a camera change after capture does not move the snapshot (view and eye stay captured)',
      sameCell(phase0.afterCamera, phase0.old.row, phase0.old.col) &&
      sameNumbers(phase0.eyeOld, [40, -30, 980]) &&
      sameNumbers(phase0.eyeAfterCamera, [40, -30, 980]) &&
      sameNumbers(phase0.liveEye, [180, -120, 700]),
      `captured eye ${phase0.eyeAfterCamera.map((n) => +n.toFixed(1)).join(', ')} vs live ${phase0.liveEye.join(', ')}`);
    check('snapshot: clone() shares the captured record', phase0.shared === true);

    await browser.evaluate('window.__phase = 1; redraw()');
    await browser.waitFor('window.__frame >= 2', 'snapshot second frame');
    await sleep(80);
    const phase1 = await browser.evaluate(`({
      newEye: window.__newEye,
      newHit: window.__newHit,
      old: window.__old,
      newOld: window.__newOld,
      recaptured: window.__recaptured,
      twinKept: window.__twinKept,
      twinHit: window.__twinHit
    })`);
    check('snapshot: a new draw captures the moved camera',
      sameNumbers(phase1.newEye, [180, -120, 700]) && sameCell(phase1.newHit, phase1.old.row, phase1.old.col),
      `eye ${phase1.newEye.map((n) => +n.toFixed(1)).join(', ')}, hit ${cellOf(phase1.newHit)}`);
    check('snapshot: a capture replaces the record; the clone keeps the old one',
      phase1.recaptured === true && phase1.twinKept === true &&
      sameCell(phase1.twinHit, phase1.old.row, phase1.old.col),
      `clone hit ${cellOf(phase1.twinHit)}`);
    drainErrors();
    check('snapshot: no console errors', consoleErrors.length === 0, consoleErrors[0] ?? '');
    consoleErrors.length = 0;
  }

  // ── 3 · pixelDensity(2) ───────────────────────────────────────────────────
  {
    const v = await open('/density', 'density');
    check('pixelDensity: p5 2.4.0 and Quadrille 3.6.3',
      v.versions.p5 === '2.4.0' && v.versions.q === '3.6.3');
    const screen = await browser.evaluate('window.__screen');
    check('pixelDensity(2): the canvas is 400×400 logical and 800×800 backing',
      screen.density === 2 && screen.w === 400 && screen.h === 400 &&
      screen.buffer[0] === 800 && screen.buffer[1] === 800 &&
      screen.css[0] === 400 && screen.css[1] === 400,
      `${screen.buffer.join('×')} backing, ${screen.css.join('×')} CSS`);
    const rows = await browser.evaluate(`window.__pixels.map(({ row, col, x, y }) => {
      const b = window.__board;
      const hit = b.pick(x, y);
      return { row, col, x, y, hit: hit && { row: hit.row, col: hit.col, d: hit.distance } };
    })`);
    const bad = rows.filter((r) => !r.hit || r.hit.row !== r.row || r.hit.col !== r.col);
    check('pixelDensity(2): pick uses logical p.width/p.height, not the drawing buffer',
      bad.length === 0, `${rows.length - bad.length}/${rows.length} cells`);
    const target = rows.find((r) => r.row === 1 && r.col === 2);
    await pointerAt(target.x, target.y);
    const mouse = await browser.evaluate(`(() => {
      const b = window.__board;
      return { mx: mouseX, my: mouseY, row: b.mouseRow, col: b.mouseCol, hit: b.pick(mouseX, mouseY) };
    })()`);
    check('pixelDensity(2): a real pointer event stays in logical mouse pixels',
      near(mouse.mx, target.x, 1.01) && near(mouse.my, target.y, 1.01) &&
      mouse.row === target.row && mouse.col === target.col && sameCell(mouse.hit, target.row, target.col),
      `mouse (${mouse.mx}, ${mouse.my}) → ${mouse.row}, ${mouse.col}`);
    drainErrors();
    check('pixelDensity: no console errors', consoleErrors.length === 0, consoleErrors[0] ?? '');
    consoleErrors.length = 0;
  }

  // ── 4 · FBO and p5.Graphics exclusion, recordPlacement() warn/no-op, cellLength ─────
  {
    const v = await open('/exclusion', 'exclusion');
    check('exclusion: p5 2.4.0 and Quadrille 3.6.3',
      v.versions.p5 === '2.4.0' && v.versions.q === '3.6.3');
    const main = await browser.evaluate('window.__main');
    check('exclusion: the main draw captures a 40-pixel placement',
      main.cell === 40 && sameCell(main.pick, 2, 1), `cell ${main.cell}, pick ${cellOf(main.pick)}`);
    const pg = await browser.evaluate('window.__afterPg');
    check('exclusion: a p5.Graphics draw touches neither the placement nor its cellLength',
      pg.same === true && pg.cell === 40 && pg.live === 20 && sameCell(pg.pick, 2, 1) && pg.warned === 0,
      `record ${pg.cell}, live _cellLength ${pg.live}`);
    const fbo = await browser.evaluate('window.__inFbo');
    check('exclusion: an active-FBO draw touches neither the placement nor its cellLength',
      fbo.same === true && fbo.cell === 40 && fbo.live === 30 && fbo.active === true,
      `record ${fbo.cell}, live _cellLength ${fbo.live}`);
    const fboRecord = await browser.evaluate('window.__fboRecord');
    check('exclusion: recordPlacement() with an active framebuffer warns, returns this and keeps the placement',
      fboRecord.same === true && fboRecord.returnedThis === true &&
      fboRecord.warns.length === 1 && /recordPlacement\(\) skipped/.test(fboRecord.warns[0]),
      fboRecord.warns[0] ?? 'no warning');
    const afterFbo = await browser.evaluate('window.__afterFbo');
    check('exclusion: after the framebuffer ends the main placement still picks',
      afterFbo.same === true && afterFbo.active === null && sameCell(afterFbo.pick, 2, 1),
      `pick ${cellOf(afterFbo.pick)}`);
    const recapture = await browser.evaluate('window.__recapture');
    check('exclusion: an explicit recordPlacement() afterwards captures the live 30-pixel cellLength',
      recapture.changed === true && recapture.cell === 30,
      `record cell ${recapture.cell}`);
    drainErrors();
    check('exclusion: no console errors', consoleErrors.length === 0, consoleErrors[0] ?? '');
    consoleErrors.length = 0;
  }

  // ── 5 · FBO face recordPlacement(), isValid, min distance ───────────────────────────
  {
    const v = await open('/face', 'face');
    check('face: p5 2.4.0 and Quadrille 3.6.3',
      v.versions.p5 === '2.4.0' && v.versions.q === '3.6.3');
    const before = await browser.evaluate('window.__beforeRecord');
    check('face: an FBO-only draw leaves no placement, so pick is undefined and getters are undefined',
      before.placement === null && before.pick === undefined && before.row === undefined && before.col === undefined,
      `placement ${before.placement}, pick ${before.pick}, row ${before.row}`);
    const face = await browser.evaluate('window.__face');
    check('face: recordPlacement() at the face frame maps forward-projected cell centers on both faces',
      sameCell(face.nearSelf, 1, 2) && sameCell(face.farSelf, 1, 2) &&
      sameCell(face.nearAtNear, 1, 2) &&
      face.nearCell === 40 && face.farCell === 40 && face.separate === true,
      `near ${cellOf(face.nearSelf)}, far ${cellOf(face.farSelf)}`);
    check('face: valid marks the unclamped off-board hit',
      face.outHit !== undefined && face.outValid === false && face.outHit.valid === false && face.outHit.row < 0 && face.outHit.col < 0,
      `pick (${face.outHit?.row}, ${face.outHit?.col})`);
    check('face: both faces pick the row at the same pixel and the nearer face has the smaller distance',
      face.nearAtNear && face.farAtNear &&
      face.farAtNear.distance > face.nearAtNear.distance,
      `near ${face.nearAtNear?.distance.toFixed(1)}, far ${face.farAtNear?.distance.toFixed(1)}`);
    check('face: isValid + min distance chooses the near face',
      face.candidates.length >= 1 && face.candidates[0].which === 'near',
      `candidates ${face.candidates.map((c) => `${c.which}:${c.distance.toFixed(1)}`).join(' ')}`);

    await pointerAt(face.nearPixel.x, face.nearPixel.y);
    const mouse = await browser.evaluate(`(() => {
      const near = window.__board, far = window.__far;
      return {
        mx: mouseX, my: mouseY,
        nearRow: near.mouseRow, nearCol: near.mouseCol, nearHit: near.pick(mouseX, mouseY),
        farRow: far.mouseRow, farCol: far.mouseCol, farHit: far.pick(mouseX, mouseY)
      };
    })()`);
    check('face: mouseRow/mouseCol use each placed board at the real pointer',
      mouse.nearRow === 1 && mouse.nearCol === 2 &&
      sameCell(mouse.nearHit, 1, 2) &&
      sameCell(mouse.farHit, mouse.farRow, mouse.farCol),
      `near ${mouse.nearRow}, ${mouse.nearCol}; far ${mouse.farRow}, ${mouse.farCol}`);
    drainErrors();
    check('face: no console errors', consoleErrors.length === 0, consoleErrors[0] ?? '');
    consoleErrors.length = 0;
  }

  // ── 6 · P2D auto-capture, transforms, valid and undefined ─────────────────
  {
    const v = await open('/p2d', 'p2d');
    check('P2D: p5 2.4.0 and Quadrille 3.6.3',
      v.versions.p5 === '2.4.0' && v.versions.q === '3.6.3');
    const before = await browser.evaluate('window.__before');
    check('P2D: before the main draw pick and getters are undefined; a graphics draw leaves no placement',
      before.placement === null && before.pick === undefined && before.row === undefined && before.col === undefined &&
      before.graphicsPlacement === null && before.graphicsPick === undefined,
      `placement ${before.placement}, pick ${before.pick}`);
    const main = await browser.evaluate('window.__main');
    check('P2D: the main draw captures a p2d placement', main.kind === 'p2d', `kind ${main.kind}`);
    const rows = await browser.evaluate(`window.__main.pixels.map(({ row, col, x, y }) => {
      const b = window.__board;
      const hit = b.pick(x, y);
      return { row, col, hit: hit && { row: hit.row, col: hit.col, valid: hit.valid, hasDistance: 'distance' in hit } };
    })`);
    const bad = rows.filter((r) => !r.hit || r.hit.row !== r.row || r.hit.col !== r.col || r.hit.valid !== true || r.hit.hasDistance);
    check('P2D: every forward-projected cell center picks its own cell, valid true, no distance',
      bad.length === 0, `${rows.length - bad.length}/${rows.length} cells${bad.length ? `; first bad ${JSON.stringify(bad[0])}` : ''}`);
    check('P2D: an off-board pixel stays unclamped and reports valid false',
      main.outHit && main.outHit.row === 0 && main.outHit.col === 4 && main.outHit.valid === false &&
      !('distance' in main.outHit),
      `pick ${main.outHit ? `${main.outHit.row}, ${main.outHit.col}, valid ${main.outHit.valid}` : 'undefined'}`);
    const centered = await browser.evaluate('window.__centered');
    check('P2D: origin CENTER captures the board frame',
      centered.kind === 'p2d' && sameCell(centered.hit, 3, 2) && centered.hit.valid === true,
      `hit ${cellOf(centered.hit)}`);
    const graphics = await browser.evaluate('window.__graphics');
    check('P2D: a p5.Graphics draw leaves the main placement and its cellLength alone',
      graphics.same === true && graphics.cell === 40 && sameCell(graphics.pick, 1, 1),
      `cell ${graphics.cell}, pick ${cellOf(graphics.pick)}`);
    const target = main.pixels.find((p) => p.row === 1 && p.col === 2);
    await pointerAt(target.x, target.y);
    const mouse = await browser.evaluate(`(() => {
      const b = window.__board;
      return { mx: mouseX, my: mouseY, row: b.mouseRow, col: b.mouseCol, hit: b.pick(mouseX, mouseY) };
    })()`);
    check('P2D: a real pointer event reaches mouseRow/mouseCol and pick through the transform',
      near(mouse.mx, target.x, 1.01) && near(mouse.my, target.y, 1.01) &&
      mouse.row === target.row && mouse.col === target.col && sameCell(mouse.hit, target.row, target.col) &&
      mouse.hit.valid === true,
      `mouse (${mouse.mx}, ${mouse.my}) → ${mouse.row}, ${mouse.col}`);
    drainErrors();
    check('P2D: no console errors', consoleErrors.length === 0, consoleErrors[0] ?? '');
    consoleErrors.length = 0;
  }

  // ── 7 · P2D pixelDensity(2) ───────────────────────────────────────────────
  {
    const v = await open('/p2d/density', 'p2d density');
    check('P2D pixelDensity: p5 2.4.0 and Quadrille 3.6.3',
      v.versions.p5 === '2.4.0' && v.versions.q === '3.6.3');
    const screen = await browser.evaluate('window.__screen');
    check('P2D pixelDensity(2): the canvas is 400×400 logical and 800×800 backing',
      screen.density === 2 && screen.w === 400 && screen.h === 400 &&
      screen.buffer[0] === 800 && screen.buffer[1] === 800 &&
      screen.css[0] === 400 && screen.css[1] === 400,
      `${screen.buffer.join('×')} backing, ${screen.css.join('×')} CSS`);
    const state = await browser.evaluate('window.__state');
    check('P2D pixelDensity(2): placement carries a p2d kind and 40-pixel cells',
      state.kind === 'p2d' && state.cell === 40, `kind ${state.kind}, cell ${state.cell}`);
    const rows = await browser.evaluate(`window.__pixels.map(({ row, col, x, y }) => {
      const b = window.__board;
      const hit = b.pick(x, y);
      return { row, col, x, y, hit: hit && { row: hit.row, col: hit.col, valid: hit.valid } };
    })`);
    const bad = rows.filter((r) => !r.hit || r.hit.row !== r.row || r.hit.col !== r.col || r.hit.valid !== true);
    check('P2D pixelDensity(2): pick uses the logical canvas pixels, not the drawing buffer',
      bad.length === 0, `${rows.length - bad.length}/${rows.length} cells`);
    const target = rows.find((r) => r.row === 1 && r.col === 2);
    await pointerAt(target.x, target.y);
    const mouse = await browser.evaluate(`(() => {
      const b = window.__board;
      return { mx: mouseX, my: mouseY, row: b.mouseRow, col: b.mouseCol, hit: b.pick(mouseX, mouseY) };
    })()`);
    check('P2D pixelDensity(2): a real pointer stays in logical mouse pixels',
      near(mouse.mx, target.x, 1.01) && near(mouse.my, target.y, 1.01) &&
      mouse.row === target.row && mouse.col === target.col && sameCell(mouse.hit, target.row, target.col),
      `mouse (${mouse.mx}, ${mouse.my}) → ${mouse.row}, ${mouse.col}`);
    drainErrors();
    check('P2D pixelDensity: no console errors', consoleErrors.length === 0, consoleErrors[0] ?? '');
    consoleErrors.length = 0;
  }

  // ── 8 · P2D recordPlacement() in a sketch-owned frame ──────────────────────
  {
    const v = await open('/p2d/record', 'p2d record');
    check('P2D recordPlacement: p5 2.4.0 and Quadrille 3.6.3',
      v.versions.p5 === '2.4.0' && v.versions.q === '3.6.3');
    const auto = await browser.evaluate('window.__auto');
    const manual = await browser.evaluate('window.__manual');
    check('P2D recordPlacement: auto-capture then an explicit recapture in a sketch-owned frame',
      auto && auto.row === 1 && auto.col === 1 && auto.valid === true &&
      manual.kind === 'p2d' && manual.returnedThis === true && manual.warns.length === 0 &&
      manual.hit && manual.hit.row === 1 && manual.hit.col === 1 && manual.hit.valid === true,
      `auto ${cellOf(auto)}, manual ${cellOf(manual.hit)}, warnings ${manual.warns.length}`);
    drainErrors();
    check('P2D recordPlacement: no console errors', consoleErrors.length === 0, consoleErrors[0] ?? '');
    consoleErrors.length = 0;
  }
} finally {
  await browser.close();
  server.close();
}

const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.error(`[pick-probe] ${failed.length} of ${results.length} check(s) failed`);
  process.exit(1);
}
console.log(`[pick-probe] ${results.length} check(s): all good against ${base}`);
process.exit(0);
