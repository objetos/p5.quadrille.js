import { test } from 'node:test';
import assert from 'node:assert/strict';
import p5 from 'p5';
import Quadrille from '../src/quadrille.js';

const STUB = { floor: Math.floor };

/** A RendererGL-shaped stub: real prototype methods, bare matrices in states. */
function rendererStub({ width = 800, height = 600, camera = true } = {}) {
  const renderer = Object.create(p5.RendererGL.prototype);
  renderer.width = width;
  renderer.height = height;
  renderer.activeFramebuffers = [];
  const states = {
    uModelMatrix: new p5.Matrix(4),
    uViewMatrix: new p5.Matrix(4),
    uPMatrix: new p5.Matrix(4),
    curCamera: null,
    setValue(key, value) { this[key] = value; }
  };
  renderer.states = states;
  if (camera) {
    const cam = new p5.Camera(renderer);
    states.curCamera = cam;
    cam._computeCameraDefaultSettings();
    cam._setDefaultCamera();
  }
  return renderer;
}

function p5Stub(renderer, { width = renderer.width, height = renderer.height, mouseX = 0, mouseY = 0 } = {}) {
  return { _renderer: renderer, width, height, mouseX, mouseY, floor: Math.floor };
}

/** A Renderer2D-shaped stub: real prototype methods, one live screen matrix. */
function renderer2dStub(screen = new p5.Matrix(4)) {
  const renderer = Object.create(p5.Renderer2D.prototype);
  renderer.width = 400;
  renderer.height = 400;
  renderer.getWorldToScreenMatrix = () => screen;
  return renderer;
}

function setModel(renderer, matrix) {
  renderer.states.uModelMatrix = matrix;
}

function translate(x, y, z = 0) {
  const m = new p5.Matrix(4);
  m.translate([x, y, z]);
  return m;
}

/** Forward projection with the renderer's own matrices — no pick code involved. */
function project(renderer, x, y, width = renderer.width, height = renderer.height) {
  const world = renderer.uModelMatrix.multiplyVec4(x, y, 0, 1);
  const eye = renderer.uViewMatrix.multiplyVec4(world[0], world[1], world[2], 1);
  const clip = renderer.uPMatrix.multiplyVec4(eye[0], eye[1], eye[2], 1);
  return [(clip[0] / clip[3] + 1) * width / 2, (1 - clip[1] / clip[3]) * height / 2];
}

function placement({ m = new p5.Matrix(4), v = new p5.Matrix(4), p = new p5.Matrix(4), cellLength = 0.5 } = {}) {
  return { kind: 'webgl', m, v, p, cellLength, ex: 0, ey: 0, ez: 0, inv: undefined };
}

function p2dPlacement({ screen = new p5.Matrix(4), cellLength = 0.5 } = {}) {
  return { kind: 'p2d', screen, cellLength, inv: undefined };
}

function withInvertSpy(run) {
  const original = p5.Matrix.prototype.invert;
  let calls = 0;
  p5.Matrix.prototype.invert = function (...args) {
    calls++;
    return original.apply(this, args);
  };
  try {
    return run(() => calls);
  } finally {
    p5.Matrix.prototype.invert = original;
  }
}

test('the installed p5 is the verified baseline', () => {
  assert.equal(p5.prototype.VERSION, '2.4.0');
  assert.equal(p5.VERSION, '2.4.0');
});

test('the stub renderer carries real p5.Camera matrices with the 2.4.0 projection sign', () => {
  const r = rendererStub();
  // p5 perspectives have a negative y scale: the y row of the projection is -f < 0.
  assert.ok(r.uPMatrix.mat4[5] < 0);
  assert.equal(r.uPMatrix.mat4[15], 0);
  assert.equal(r.uViewMatrix.mat4[14], -800);
  assert.equal(r.states.curCamera.eyeZ, 800);
});

test('recordPlacement() captures copies, cellLength and the camera eye', () => {
  const r = rendererStub();
  const q = new Quadrille(p5Stub(r), 4, 4);
  q._cellLength = 50;
  const model = translate(-100, -100);
  const modelBefore = Array.from(model.mat4);
  setModel(r, model);
  assert.equal(q._placement, null);
  assert.equal(q.recordPlacement(), q);
  const pl = q._placement;
  assert.equal(pl.kind, 'webgl');
  assert.equal(pl.cellLength, 50);
  assert.deepEqual([pl.ex, pl.ey, pl.ez], [0, 0, 800]);
  assert.equal(pl.inv, undefined);
  assert.notEqual(pl.m, r.uModelMatrix);
  assert.notEqual(pl.v, r.uViewMatrix);
  assert.notEqual(pl.p, r.uPMatrix);
  assert.deepEqual(Array.from(pl.m.mat4), Array.from(r.uModelMatrix.mat4));
  assert.deepEqual(Array.from(pl.v.mat4), Array.from(r.uViewMatrix.mat4));
  assert.deepEqual(Array.from(pl.p.mat4), Array.from(r.uPMatrix.mat4));
  // Live matrices move; the snapshot does not.
  r.uModelMatrix.translate([10, 0, 0]);
  r.states.curCamera.camera(300, 200, 900, 0, 0, 0, 0, 1, 0);
  assert.deepEqual(Array.from(pl.m.mat4), modelBefore);
  assert.deepEqual([pl.ex, pl.ey, pl.ez], [0, 0, 800]);
});

test('pick does not read the live camera or the live matrices', () => {
  const r = rendererStub();
  const model = translate(-100, -100);
  setModel(r, model);
  const q = new Quadrille(p5Stub(r), 4, 4);
  q._cellLength = 50;
  q.recordPlacement();
  const [px, py] = project(r, 125, 75);
  const first = q.pick(px, py);
  assert.deepEqual([first.row, first.col], [1, 2]);
  // Move both the camera and the live model matrix; the snapshot still answers.
  r.states.curCamera.camera(300, 200, 900, 0, 0, 0, 0, 1, 0);
  r.uModelMatrix.translate([40, -30, 0]);
  assert.deepEqual(q.pick(px, py), first);
  assert.equal(q._placement.cellLength, 50);
});

test('the eye falls back to the snapshot view matrix when no camera is attached', () => {
  const r = rendererStub();
  r.states.curCamera = null;
  const pl = Quadrille._placementOf(r, 50);
  assert.ok(Math.abs(pl.ex) < 1e-3 && Math.abs(pl.ey) < 1e-3 && Math.abs(pl.ez - 800) < 1e-3);
  assert.equal(pl.inv, undefined);
});

test('pick maps forward-projected cell centers on a moved, rotated board (corner frame)', () => {
  const r = rendererStub();
  r.states.curCamera.camera(120, -90, 700, 0, 0, 0, 0, 1, 0);
  const model = translate(-100, -100);
  model.rotate4x4(0.25, 0, 0, 1);
  setModel(r, model);
  const q = new Quadrille(p5Stub(r), 4, 4);
  q._cellLength = 50;
  q.recordPlacement();
  for (const [row, col] of [[0, 0], [1, 2], [3, 3], [2, 0]]) {
    const [px, py] = project(r, (col + 0.5) * 50, (row + 0.5) * 50);
    const hit = q.pick(px, py);
    assert.deepEqual([hit.row, hit.col], [row, col], `cell (${row}, ${col}) at (${px}, ${py})`);
    const world = r.uModelMatrix.multiplyVec4((col + 0.5) * 50, (row + 0.5) * 50, 0, 1);
    const pl = q._placement;
    const distance = Math.hypot(world[0] - pl.ex, world[1] - pl.ey, world[2] - pl.ez);
    assert.ok(Math.abs(hit.distance - distance) < 1e-3, `distance ${hit.distance} against ${distance}`);
  }
});

test('pick maps forward-projected cell centers under the center frame too', () => {
  const r = rendererStub({ width: 400, height: 400 });
  const q = new Quadrille(p5Stub(r), 3, 3);
  q._cellLength = 50;
  q.recordPlacement();
  for (const [row, col] of [[0, 0], [1, 1], [2, 2]]) {
    const [px, py] = project(r, (col + 0.5) * 50, (row + 0.5) * 50);
    const hit = q.pick(px, py);
    assert.deepEqual([hit.row, hit.col], [row, col]);
  }
  const outside = q.pick(1000, -50);
  assert.ok(outside.row < 0 && outside.col > 2, 'row/col are unclamped');
});

test('the lazy inverse is computed once per placement and shared by clone()', () => {
  const r = rendererStub();
  const model = translate(-100, -100);
  setModel(r, model);
  const q = new Quadrille(p5Stub(r), 4, 4);
  q._cellLength = 50;
  q.recordPlacement();
  const [px, py] = project(r, 125, 75);
  const twin = q.clone();
  assert.equal(twin._placement, q._placement);
  withInvertSpy((calls) => {
    assert.equal(calls(), 0);
    const hit = q.pick(px, py);
    assert.deepEqual([hit.row, hit.col], [1, 2]);
    assert.equal(calls(), 1);
    assert.ok(q._placement.inv instanceof p5.Matrix);
    assert.deepEqual(twin.pick(px, py), hit);
    assert.equal(calls(), 1);
    q.pick(px, py);
    assert.equal(calls(), 1);
  });
  // A capture replaces the record; the shared old record is never mutated.
  const old = q._placement;
  const oldM = Array.from(old.m.mat4);
  const oldHit = twin.pick(px, py);
  setModel(r, translate(-250, 100));
  q.recordPlacement();
  assert.notEqual(q._placement, old);
  assert.equal(twin._placement, old);
  assert.deepEqual(Array.from(old.m.mat4), oldM);
  assert.deepEqual(twin.pick(px, py), oldHit);
});

test('a singular placement caches a null inverse and every query is undefined', () => {
  const r = rendererStub();
  const model = new p5.Matrix(4);
  model.scale(1, 1, 0);
  setModel(r, model);
  const q = new Quadrille(p5Stub(r, { mouseX: 200, mouseY: 150 }), 4, 4);
  q._cellLength = 50;
  q.recordPlacement();
  assert.equal(q._placement.inv, undefined);
  withInvertSpy((calls) => {
    assert.equal(q.pick(200, 150), undefined);
    assert.equal(q._placement.inv, null);
    assert.equal(calls(), 1);
    assert.equal(q.pick(200, 150), undefined);
    assert.equal(q.mouseRow, undefined);
    assert.equal(q.mouseCol, undefined);
    assert.equal(calls(), 1);
  });
});

test('the pure seam: positive rows and columns, unclamped, t bounded', () => {
  const pl = placement();
  assert.deepEqual(Quadrille._query(pl, 50, 50, 100, 100), { x: 0, y: 0, row: 0, col: 0 });
  assert.deepEqual(Quadrille._query(pl, 75, 25, 100, 100), { x: 0.5, y: 0.5, row: 1, col: 1 });
  const outside = Quadrille._query(pl, 125, 125, 100, 100);
  assert.deepEqual([outside.row, outside.col], [-3, 3]);
  assert.equal(outside.x, 1.5);
  assert.equal(outside.y, -1.5);
  // Board behind the near plane (t < 0) and beyond the far plane (t > 1).
  assert.equal(Quadrille._query(placement({ m: translate(0, 0, -10) }), 50, 50, 100, 100), null);
  assert.equal(Quadrille._query(placement({ m: translate(0, 0, 10) }), 50, 50, 100, 100), null);
});

test('the pure seam: a plane parallel to the ray is null', () => {
  // local x → world z, local y → world y, local z → world −x: the view ray
  // (world +z) has no local z component, so near and far land on one z.
  const edgeOn = new p5.Matrix([0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(Quadrille._query(placement({ m: edgeOn }), 50, 50, 100, 100), null);
  assert.equal(Quadrille._query(placement({ m: edgeOn }), 75, 25, 100, 100), null);
});

test('the pure seam: a near-zero or non-finite w is null', () => {
  // Last row [0, 0, 1, -1] gives w = z - 1: exactly zero at the far plane.
  const zeroAtFar = new p5.Matrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, -1]);
  const invFar = zeroAtFar.copy().invert(zeroAtFar);
  assert.equal(Quadrille._query(placement({ m: invFar }), 50, 50, 100, 100), null);
  // Last row [0, 0, 1, 1] gives w = z + 1: zero at the near plane.
  const zeroAtNear = new p5.Matrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1]);
  const invNear = zeroAtNear.copy().invert(zeroAtNear);
  assert.equal(Quadrille._query(placement({ m: invNear }), 50, 50, 100, 100), null);
  // A NaN w takes the same guard.
  const nan = new p5.Matrix(4);
  nan.setElement(15, NaN);
  assert.equal(Quadrille._unproject(nan, 0, 0, 0), null);
});

test('pick is undefined without a matching placement; getters follow the same query', () => {
  const p2d = renderer2dStub(new p5.Matrix(4));
  const qp = new Quadrille(p5Stub(p2d, { mouseX: 125, mouseY: 75 }), 4, 4);
  qp._cellLength = 50;
  assert.equal(qp.pick(50, 50), undefined);
  assert.equal(qp.mouseRow, undefined);
  assert.equal(qp.mouseCol, undefined);

  const r = rendererStub();
  setModel(r, translate(-100, -100));
  const p = p5Stub(r, { mouseX: 0, mouseY: 0 });
  const q = new Quadrille(p, 4, 4);
  q._cellLength = 50;
  assert.equal(q.pick(200, 200), undefined);
  assert.equal(q.mouseRow, undefined);
  assert.equal(q.mouseCol, undefined);
  q.recordPlacement();
  const [px, py] = project(r, 125, 75);
  p.mouseX = px;
  p.mouseY = py;
  assert.equal(q.mouseRow, 1);
  assert.equal(q.mouseCol, 2);
  const hit = q.pick(px, py);
  assert.deepEqual([hit.row, hit.col], [1, 2]);
  assert.equal(hit.valid, true);
  assert.ok(hit.distance > 0);
});

test('recordPlacement() captures a P2D placement and its world-to-screen matrix', () => {
  const live = new p5.Matrix(4);
  live.translate([120, 80, 0]);
  live.rotate4x4(0.3, 0, 0, 1);
  const r = renderer2dStub(live);
  const q = new Quadrille(p5Stub(r), 4, 4);
  q._cellLength = 50;
  assert.equal(q.recordPlacement(), q);
  const pl = q._placement;
  assert.equal(pl.kind, 'p2d');
  assert.equal(pl.cellLength, 50);
  assert.equal(pl.inv, undefined);
  assert.notEqual(pl.screen, live);
  const before = Array.from(live.mat4);
  live.translate([10, 0, 0]);
  assert.deepEqual(Array.from(pl.screen.mat4), before);
});

test('P2D pick maps forward-projected cell centers; out-of-board cells stay unclamped but invalid', () => {
  const screen = new p5.Matrix(4);
  screen.translate([140, 90, 0]);
  screen.rotate4x4(-0.28, 0, 0, 1);
  const r = renderer2dStub(screen);
  const q = new Quadrille(p5Stub(r), 4, 4);
  q._cellLength = 50;
  q.recordPlacement();
  const toPixel = (x, y) => {
    const v = screen.multiplyVec4(x, y, 0, 1);
    return [v[0] / v[3], v[1] / v[3]];
  };
  for (const [row, col] of [[0, 0], [1, 2], [3, 3], [2, 0]]) {
    const [px, py] = toPixel((col + 0.5) * 50, (row + 0.5) * 50);
    const hit = q.pick(px, py);
    assert.deepEqual([hit.row, hit.col], [row, col]);
    assert.equal(hit.valid, true);
    assert.equal('distance' in hit, false);
  }
  const [ox, oy] = toPixel(4.5 * 50, 0.5 * 50);
  const outside = q.pick(ox, oy);
  assert.deepEqual([outside.row, outside.col], [0, 4]);
  assert.equal(outside.valid, false);
});

test('P2D mouseRow/mouseCol use the placement; legacy screenRow/screenCol stay frozen', () => {
  const screen = new p5.Matrix(4);
  screen.translate([100, 50, 0]);
  const r = renderer2dStub(screen);
  const p = p5Stub(r, { mouseX: 100 + 125, mouseY: 50 + 75 });
  const q = new Quadrille(p, 4, 4);
  q._cellLength = 50;
  q.recordPlacement();
  assert.equal(q.mouseRow, 1);
  assert.equal(q.mouseCol, 2);
  assert.equal(q.screenRow(75), 1);
  assert.equal(q.screenCol(125), 2);
});

test('the P2D lazy inverse is computed once per placement and shared by clone()', () => {
  const screen = new p5.Matrix(4);
  screen.translate([120, 80, 0]);
  const r = renderer2dStub(screen);
  const q = new Quadrille(p5Stub(r), 4, 4);
  q._cellLength = 50;
  q.recordPlacement();
  const v = screen.multiplyVec4(125, 75, 0, 1);
  const px = v[0] / v[3];
  const py = v[1] / v[3];
  const twin = q.clone();
  assert.equal(twin._placement, q._placement);
  withInvertSpy((calls) => {
    assert.equal(calls(), 0);
    const hit = q.pick(px, py);
    assert.deepEqual([hit.row, hit.col], [1, 2]);
    assert.equal(calls(), 1);
    assert.ok(q._placement.inv instanceof p5.Matrix);
    assert.deepEqual(twin.pick(px, py), hit);
    assert.equal(calls(), 1);
  });
});

test('a singular P2D placement caches a null inverse and every query is undefined', () => {
  const screen = new p5.Matrix(4);
  screen.scale(1, 0, 1);
  const r = renderer2dStub(screen);
  const q = new Quadrille(p5Stub(r, { mouseX: 200, mouseY: 150 }), 4, 4);
  q._cellLength = 50;
  q.recordPlacement();
  assert.equal(q._placement.inv, undefined);
  withInvertSpy((calls) => {
    assert.equal(q.pick(200, 150), undefined);
    assert.equal(q._placement.inv, null);
    assert.equal(calls(), 1);
    assert.equal(q.pick(200, 150), undefined);
    assert.equal(q.mouseRow, undefined);
    assert.equal(calls(), 1);
  });
});

test('recordPlacement() warns and keeps the previous placement for an unsupported renderer or active framebuffer', () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const unsupported = { _renderer: {}, width: 400, height: 400, mouseX: 0, mouseY: 0, floor: Math.floor };
    const q2d = new Quadrille(unsupported, 2, 2);
    assert.equal(q2d.recordPlacement(), q2d);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /recordPlacement\(\) skipped/);
    assert.equal(q2d._placement, null);

    const r = rendererStub();
    const q = new Quadrille(p5Stub(r), 4, 4);
    q._cellLength = 50;
    setModel(r, translate(-100, -100));
    q.recordPlacement();
    const kept = q._placement;
    warnings.length = 0;
    r.activeFramebuffers.push({});
    q.recordPlacement();
    assert.equal(warnings.length, 1);
    assert.equal(q._placement, kept);
    r.activeFramebuffers.pop();
    setModel(r, translate(-50, -50));
    q.recordPlacement();
    assert.notEqual(q._placement, kept);
    assert.equal(q._placement.cellLength, 50);
    q._cellLength = 25;
    q.recordPlacement();
    assert.equal(q._placement.cellLength, 25);
    q._cellLength = 0;
    q.recordPlacement();
    assert.equal(q._placement.cellLength, Quadrille.cellLength);
  } finally {
    console.warn = originalWarn;
  }
});

test('constructor, helpers and clone initialize or share the placement field', () => {
  const q = new Quadrille(STUB, 2, 2);
  assert.equal(q._placement, null);
  assert.equal(new Quadrille(STUB, [[1]])._placement, null);
  assert.equal(Quadrille._view(STUB, [[1, 2]])._placement, null);
  assert.equal(q.or(new Quadrille(STUB, 2, 2))._placement, null);
  const pl = placement();
  q._placement = pl;
  assert.equal(q.clone()._placement, pl);
});
