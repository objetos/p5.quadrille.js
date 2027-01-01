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
  return { m, v, p, cellLength, ex: 0, ey: 0, ez: 0, inv: undefined };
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

test('place() captures copies, cellLength and the camera eye', () => {
  const r = rendererStub();
  const q = new Quadrille(p5Stub(r), 4, 4);
  q._cellLength = 50;
  const model = translate(-100, -100);
  const modelBefore = Array.from(model.mat4);
  setModel(r, model);
  assert.equal(q._placement, null);
  assert.equal(q.place(), q);
  const pl = q._placement;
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
  q.place();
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
  q.place();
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
  q.place();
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
  q.place();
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
  q.place();
  assert.notEqual(q._placement, old);
  assert.equal(twin._placement, old);
  assert.deepEqual(Array.from(old.m.mat4), oldM);
  assert.deepEqual(twin.pick(px, py), oldHit);
});

test('a singular placement caches a null inverse and every query is null/undefined', () => {
  const r = rendererStub();
  const model = new p5.Matrix(4);
  model.scale(1, 1, 0);
  setModel(r, model);
  const q = new Quadrille(p5Stub(r, { mouseX: 200, mouseY: 150 }), 4, 4);
  q._cellLength = 50;
  q.place();
  assert.equal(q._placement.inv, undefined);
  withInvertSpy((calls) => {
    assert.equal(q.pick(200, 150), null);
    assert.equal(q._placement.inv, null);
    assert.equal(calls(), 1);
    assert.equal(q.pick(200, 150), null);
    assert.equal(q.mouseRow, undefined);
    assert.equal(q.mouseCol, undefined);
    assert.equal(calls(), 1);
  });
});

test('the pure seam: positive rows and columns, unclamped, t bounded', () => {
  const pl = placement();
  assert.deepEqual(Quadrille._ray(pl, 50, 50, 100, 100), { x: 0, y: 0, row: 0, col: 0 });
  assert.deepEqual(Quadrille._ray(pl, 75, 25, 100, 100), { x: 0.5, y: 0.5, row: 1, col: 1 });
  const outside = Quadrille._ray(pl, 125, 125, 100, 100);
  assert.deepEqual([outside.row, outside.col], [-3, 3]);
  assert.equal(outside.x, 1.5);
  assert.equal(outside.y, -1.5);
  // Board behind the near plane (t < 0) and beyond the far plane (t > 1).
  assert.equal(Quadrille._ray(placement({ m: translate(0, 0, -10) }), 50, 50, 100, 100), null);
  assert.equal(Quadrille._ray(placement({ m: translate(0, 0, 10) }), 50, 50, 100, 100), null);
});

test('the pure seam: a plane parallel to the ray is null', () => {
  // local x → world z, local y → world y, local z → world −x: the view ray
  // (world +z) has no local z component, so near and far land on one z.
  const edgeOn = new p5.Matrix([0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(Quadrille._ray(placement({ m: edgeOn }), 50, 50, 100, 100), null);
  assert.equal(Quadrille._ray(placement({ m: edgeOn }), 75, 25, 100, 100), null);
});

test('the pure seam: a near-zero or non-finite w is null', () => {
  // Last row [0, 0, 1, -1] gives w = z - 1: exactly zero at the far plane.
  const zeroAtFar = new p5.Matrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, -1]);
  const invFar = zeroAtFar.copy().invert(zeroAtFar);
  assert.equal(Quadrille._ray(placement({ m: invFar }), 50, 50, 100, 100), null);
  // Last row [0, 0, 1, 1] gives w = z + 1: zero at the near plane.
  const zeroAtNear = new p5.Matrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1]);
  const invNear = zeroAtNear.copy().invert(zeroAtNear);
  assert.equal(Quadrille._ray(placement({ m: invNear }), 50, 50, 100, 100), null);
  // A NaN w takes the same guard.
  const nan = new p5.Matrix(4);
  nan.setElement(15, NaN);
  assert.equal(Quadrille._unproject(nan, 0, 0, 0), null);
});

test('pick is null outside WEBGL or without a placement; getters follow the same query', () => {
  const p2d = { _renderer: {}, width: 400, height: 400, mouseX: 125, mouseY: 75, floor: Math.floor };
  const q2d = new Quadrille(p2d, 4, 4);
  q2d._cellLength = 50;
  assert.equal(q2d.pick(50, 50), null);
  q2d._placement = placement();
  assert.equal(q2d.pick(50, 50), null);
  assert.equal(q2d.mouseRow, 1);
  assert.equal(q2d.mouseCol, 2);
  assert.equal(q2d.mouseRow, q2d.screenRow(75));
  assert.equal(q2d.mouseCol, q2d.screenCol(125));

  const r = rendererStub();
  setModel(r, translate(-100, -100));
  const p = p5Stub(r, { mouseX: 0, mouseY: 0 });
  const q = new Quadrille(p, 4, 4);
  q._cellLength = 50;
  assert.equal(q.pick(200, 200), null);
  assert.equal(q.mouseRow, undefined);
  assert.equal(q.mouseCol, undefined);
  q.place();
  const [px, py] = project(r, 125, 75);
  p.mouseX = px;
  p.mouseY = py;
  assert.equal(q.mouseRow, 1);
  assert.equal(q.mouseCol, 2);
  const hit = q.pick(px, py);
  assert.deepEqual([hit.row, hit.col], [1, 2]);
  assert.ok(hit.distance > 0);
});

test('place() warns and keeps the previous placement outside the main WEBGL canvas', () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const p2d = { _renderer: {}, width: 400, height: 400, mouseX: 0, mouseY: 0, floor: Math.floor };
    const q2d = new Quadrille(p2d, 2, 2);
    assert.equal(q2d.place(), q2d);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /place\(\) skipped/);
    assert.equal(q2d._placement, null);

    const r = rendererStub();
    const q = new Quadrille(p5Stub(r), 4, 4);
    q._cellLength = 50;
    setModel(r, translate(-100, -100));
    q.place();
    const kept = q._placement;
    warnings.length = 0;
    r.activeFramebuffers.push({});
    q.place();
    assert.equal(warnings.length, 1);
    assert.equal(q._placement, kept);
    r.activeFramebuffers.pop();
    setModel(r, translate(-50, -50));
    q.place();
    assert.notEqual(q._placement, kept);
    assert.equal(q._placement.cellLength, 50);
    q._cellLength = 25;
    q.place();
    assert.equal(q._placement.cellLength, 25);
    q._cellLength = 0;
    q.place();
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
