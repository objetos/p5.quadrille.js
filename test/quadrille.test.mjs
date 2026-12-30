import { test } from 'node:test';
import assert from 'node:assert/strict';
import Quadrille from '../src/quadrille.js';

const color = (...args) => (args.length === 1 ? args[0] : args);
const STUB = {
  color,
  random: Math.random,
  int: Math.floor,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
  red: () => 255,
  green: () => 0,
  blue: () => 0,
  alpha: () => 255
};

test('constructs an owned rectangular board from a ragged array', () => {
  const q = new Quadrille(STUB, [[1, 2], [3, 4, 5]]);
  assert.equal(q.width, 3);
  assert.equal(q.height, 2);
  assert.deepEqual(q.toArray(), [1, 2, null, 3, 4, 5]);
});

test('mutators return this for chaining', () => {
  const q = new Quadrille(STUB, 2, 2);
  assert.equal(q.fill(0, 0, 'x'), q);
  assert.equal(q.clear(0, 0), q);
  assert.equal(q.insert(0), q);
  assert.equal(q.delete(0), q);
  assert.equal(q.rotate(), q);
});

test('visual mutators return this for chaining', () => {
  class RasterStub extends Quadrille {
    rasterizeTriangle() {
      return this;
    }
  }
  const q = new RasterStub(STUB, [[1]]);
  assert.equal(q.colorizeTriangle(0, 0, 0, 0, 0, 0, 'red'), q);
  assert.equal(q.colorize('red'), q);
  assert.equal(q.rasterize(() => {}, [0]), q);
});

test('unrecognized constructor arguments warn and leave a usable board', () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const q = new Quadrille(STUB, 3, 3, 1);
    assert.equal(q.width, 3);
    assert.equal(q.height, 3);
    assert.equal(q.isFilled(0, 0), false);
  } finally {
    console.warn = originalWarn;
  }
  assert.ok(warnings.some(w => w.includes('unrecognized constructor arguments')));
});

test('clone keeps the instance class', () => {
  class BridgeQuadrille extends Quadrille {}
  const q = new BridgeQuadrille(STUB, [[1, 2], [3, 4]]);
  const copy = q.clone();
  assert.ok(copy instanceof BridgeQuadrille);
  copy.fill(0, 0, 9);
  assert.equal(q.read(0, 0), 1);
});

test('clear() writes through a view and keeps row identity', () => {
  const arr = [[1, 2], [3, 4]];
  const view = Quadrille._view(STUB, arr);
  const row0 = arr[0];
  view.fill(0, 1, 'x');
  assert.equal(arr[0][1], 'x');
  view.clear();
  assert.deepEqual(arr, [[null, null], [null, null]]);
  assert.equal(arr[0], row0);
});

test('clear(row) writes through a view and keeps row identity', () => {
  const arr = [[1, 2], [3, 4]];
  const view = Quadrille._view(STUB, arr);
  const row1 = arr[1];
  view.clear(1);
  assert.deepEqual(arr, [[1, 2], [null, null]]);
  assert.equal(arr[1], row1);
});

test('the other clear() forms write through a view', () => {
  const arr = [[1, 1], [1, 2]];
  const view = Quadrille._view(STUB, arr);
  view.clear(({ row }) => row === 0);
  assert.deepEqual(arr, [[null, null], [1, 2]]);
  view.clear(1, 1);
  assert.deepEqual(arr, [[null, null], [1, null]]);
  view.fill(1, 0, 9);
  view.clear(1, 0, 4);
  assert.deepEqual(arr, [[null, null], [null, null]]);
});

test('a ragged view is the row-0 window: size and toArray agree', () => {
  const view = Quadrille._view(STUB, [[1], [2, 3, 4]]);
  assert.equal(view.width, 1);
  assert.equal(view.size, 2);
  assert.deepEqual(view.toArray(), [1, 2]);
  const short = Quadrille._view(STUB, [[1, 2], [3]]);
  assert.deepEqual(short.toArray(), [1, 2, 3, null]);
});

test('clone and memory2D copy the window, not the tails', () => {
  const arr = [[1], [2, 3, 4]];
  const view = Quadrille._view(STUB, arr);
  const copy = view.clone();
  assert.equal(copy.width, 1);
  assert.deepEqual(copy.toArray(), [1, 2]);
  assert.deepEqual(view.memory2D, [[1], [2]]);
  assert.deepEqual(arr, [[1], [2, 3, 4]]);
});

test('row() returns a 1×width window', () => {
  const view = Quadrille._view(STUB, [[1], [2, 3, 4]]);
  const r = view.row(1);
  assert.equal(r.width, 1);
  assert.deepEqual(r.toArray(), [2]);
  const short = Quadrille._view(STUB, [[1, 2], [3]]);
  const r2 = short.row(1);
  assert.equal(r2.width, 2);
  assert.deepEqual(r2.toArray(), [3, null]);
});

test('fill(row, value) covers the window width and leaves the tail alone', () => {
  const arr = [[1], [2, 3, 4]];
  const view = Quadrille._view(STUB, arr);
  view.fill(1, 'x');
  assert.deepEqual(arr, [[1], ['x', 3, 4]]);
  const arr2 = [[1, 2], [3]];
  const v2 = Quadrille._view(STUB, arr2);
  v2.fill(1, 'y');
  assert.deepEqual(arr2, [[1, 2], ['y', 'y']]);
});

test('whole-row clears stay inside the window and do not grow short rows', () => {
  const arr = [[1], [2, 3, 4]];
  const view = Quadrille._view(STUB, arr);
  view.clear();
  assert.deepEqual(arr, [[null], [null, 3, 4]]);
  const arr2 = [[1, 2], [3]];
  const v2 = Quadrille._view(STUB, arr2);
  v2.clear(1);
  assert.deepEqual(arr2, [[1, 2], [null]]);
  assert.equal(arr2[1].length, 1);
});

test('maze() writes through a view', () => {
  const arr = [[null, null, null], [null, null, null], [null, null, null]];
  const view = Quadrille._view(STUB, arr);
  assert.equal(view.maze('#'), view);
  assert.ok(arr.flat().includes('#'));
  assert.equal(view.isFilled(0, 0), false);
});

test('rotate() still detaches a view, as documented', () => {
  const arr = [[1, 2], [3, 4]];
  const view = Quadrille._view(STUB, arr);
  view.rotate();
  assert.deepEqual(arr, [[1, 2], [3, 4]]);
  arr[0][0] = 9;
  assert.notEqual(view.read(0, 0), 9);
});

test('reach and path treat filled cells as walls', () => {
  const BOARD = [
    [null, '#', null],
    [null, '#', null],
    [null, null, null]
  ];
  const q = new Quadrille(STUB, BOARD);
  assert.equal(q.reach(0, 0).read(0, 2), 6);
  const steps = q.path(0, 0, 0, 2);
  assert.equal(steps.length, 6);
  assert.deepEqual(steps.at(-1), { row: 0, col: 2 });
  assert.deepEqual(q.path(0, 0, 0, 1), []);
});

test('sort samples each distinct value once into one target', () => {
  const calls = [];
  const targets = new Set();
  let removed = 0;
  class SortingQuadrille extends Quadrille {
    static sample(params) {
      calls.push(params.value);
      targets.add(params.graphics);
      return { r: params.value, g: 0, b: 0, a: 0, total: 1 };
    }
  }
  const stub = {
    ...STUB,
    createGraphics: () => ({ remove: () => removed++ })
  };
  const q = new SortingQuadrille(stub, [[3, 1, 2, 1]]);
  assert.equal(q.sort({ cellLength: 1 }), q);
  assert.deepEqual(q.toArray(), [1, 1, 2, 3]);
  assert.equal(calls.length, 3);
  assert.equal(targets.size, 1);
  assert.equal(removed, 1);
});

test('sample reuses a caller-supplied target and does not remove it', () => {
  let removed = 0;
  const graphics = {
    pixels: new Uint8ClampedArray(16),
    background() {},
    push() {},
    pop() {},
    loadPixels() {},
    updatePixels() {},
    noStroke() {},
    fill() {},
    rect() {},
    remove() { removed++; }
  };
  const sample = Quadrille.sample({ value: 42, graphics, cellLength: 2, tileDisplay: null });
  assert.equal(sample.total, 4);
  assert.equal(removed, 0);
});

test('sample reports a missing target in instance mode', () => {
  assert.throws(() => Quadrille.sample({ value: 1 }), /pass a p5\.Graphics/);
});
