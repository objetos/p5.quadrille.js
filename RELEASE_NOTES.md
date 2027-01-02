A placement and P2D release: `place()` becomes `recordPlacement()`, picking now
works on transformed P2D boards as well as WEBGL, and the old untransformed 2D
divisions leave the documented API.

## What's changed

### The library

- **`recordPlacement()`** — the zero-argument capture introduced as `place()` in
  3.6.2 is renamed. It records the current main-canvas placement for `pick()`,
  `mouseRow` and `mouseCol`: in `WEBGL` the board-frame model, view and
  projection matrices and the camera eye; in `P2D` the world-to-screen
  transform. Both record the cell length. It draws nothing, touches no cell and
  returns the quadrille. It is main-canvas only: a `WEBGL` active framebuffer,
  or a renderer that is neither `P2D` nor `WEBGL`, warns and leaves the previous
  placement unchanged.
- **`place()` is removed.** No alias ships: `place()` was introduced in 3.6.2
  and never had an API page of its own. Replace `board.place()` with
  `board.recordPlacement()`.
- **P2D picking** — a main-canvas `drawQuadrille` now captures the 2D
  world-to-screen transform automatically, in both `P2D` and `WEBGL`, after the
  origin and x/y translations and before the cells. `pick()`, `mouseRow` and
  `mouseCol` invert it, so a 2D sketch can pre-transform the board with
  `translate()`, `rotate()`, `scale()` or `applyMatrix()` and still pick cells.
  A `p5.Graphics` target or an active framebuffer never touches the placement; a
  sketch-owned frame calls `recordPlacement()` at the board frame.
- **`pick(pixelX, pixelY)`** — main-canvas `P2D` and `WEBGL` query. Returns
  `{ row, col, valid, distance? }` or `undefined`. `row`/`col` stay unclamped so
  a caller can place another quadrille relative to the queried one; `valid` is
  `isValid(row, col)`. `distance` is `WEBGL` only (world-space eye distance). The
  query returns `undefined` on a missing placement, a mismatched renderer, a
  singular inverse, or an invalid `WEBGL` ray.
- **`mouseRow` / `mouseCol`** — use the same placement query in both renderers;
  they return `undefined` when `pick()` would.
- **`screenRow()` / `screenCol()`** — kept only for backward compatibility and
  hidden from the documented API; their untransformed arithmetic is unchanged.
  They are marked `@deprecated` and `@ignore`: the generated types carry the
  deprecation, while the API site hides them. `mouseRow`/`mouseCol` no longer
  use them.
- **Docs** — `recordPlacement()` is a Mutators page, after `maze()` and before
  `rand()`. `pick()` gains a P2D example and the framebuffer-face example moves
  to `recordPlacement()`. The `screenRow`/`screenCol` pages are removed and
  redirect to `pick()`.
- **Gates** — headless tests and the browser pick probe cover P2D transforms,
  density, origins, singular placements and the legacy helpers; the browser probe
  also checks that `place` is gone from both prototypes.

`Quadrille.VERSION` reports 3.6.3. The npm package is published separately
(`npm publish` at this tag); the release workflow deploys the API site only.

---

A picking release: `pick()` and `place()` read the board plane on the main
WEBGL canvas, `drawQuadrille` captures the placement automatically, and the
mouse getters follow the same snapshot.

## What's new

### The library

- **`pick(pixelX, pixelY)`** — main-canvas `WEBGL` board-plane query: returns
  unclamped `{ row, col, distance }` or `null`. The pixel is a logical canvas
  pixel in `mouseX`/`mouseY` space, independent of `pixelDensity`; guard
  `row`/`col` with `isValid`. `distance` is the world-space eye distance, so
  candidates for the same pixel order correctly in perspective and ortho.
- **`place()`** — zero-argument capture of a fresh placement snapshot at the
  board frame, returning `this`. It is the one-line bridge for a board displayed
  through a framebuffer texture; outside the main WEBGL canvas (or with an
  active framebuffer) it warns and leaves the previous placement unchanged.
- **Automatic capture** — a main-canvas `WEBGL` `drawQuadrille` snapshots the
  board-local model matrix, the view and projection matrices, the cell length
  and the camera eye after the origin and x/y translations and before the
  cells. Offscreen `p5.Graphics` and active-framebuffer draws never touch the
  placement; `clone()` shares the record and a new capture replaces it.
- **`mouseRow`/`mouseCol` in `WEBGL`** — the getters use the same board-plane
  query and return `undefined` when `pick` would be `null`; `P2D` is unchanged.
- **The snapshot is a copy** — live matrices and the live camera are never read
  at query time. The inverse is computed lazily on the first query and cached;
  a singular placement caches `null`.
- **p5 2.4.0** — the peer floor is `^2.4.0`, verified on exactly 2.4.0: its
  renderer matrices, `activeFramebuffer()` and `p5.Matrix.invert(a)` are the
  contract picking is built on.
- **Tests** — `npm test` runs `p5.Camera` matrices on a stub renderer, the pure
  ray/plane seam with positive and negative cases, lazy memo, singular caching,
  `clone()` sharing, and `p5.prototype.VERSION === '2.4.0'`; the browser
  pick/place probe (`node tools/pick-probe.mjs`) covers the six groups on the
  fresh bundle and local p5 2.4.0 with real pointer events.
- `Quadrille.VERSION` reports 3.6.2. The npm package is published separately
  (`npm publish` at this tag); the release workflow deploys the API site only.

---

A patch release: the sampler holds one graphics target instead of leaking one per
cell, `clear()` now writes through a live view as documented, and the data layer
ships a headless test suite.

## What's new

### The library

- **`sample` reuses its target.** `Quadrille.sample` accepts an optional `graphics`,
  renders into it and leaves it in place; when it creates its own, it removes it.
- **`sort` samples each distinct value once.** One target serves the whole sort
  instead of two renders per comparison. This also fixes `sort` in instance mode.
- **`clear()` clears in place.** A view's cells are nulled through the caller's
  rows, matching the documented write-through contract; `randomize` and `maze`
  inherit the behavior.
- **The view's board is its window.** Width is row 0's length and every verb works
  on that height×width rectangle: `toArray`, `clone`, `memory2D`, `row` and
  `fill(row, value)` pad or truncate to it, and whole-row clears leave cells
  beyond it untouched. Owned boards are unchanged.
- **`clone()` keeps the instance class.** Subclasses clone as themselves.
- **Constructor fallback.** An unmatched argument list warns and yields an empty
  board instead of leaving the instance without memory.
- **Chaining restored** on `colorize`, `colorizeTriangle` and `rasterize`.
- **Tests.** `npm test` runs a headless `node:test` suite; the test loader resolves
  `p5` to `p5/node`, so the suite runs under Node without a DOM.
- `Quadrille.VERSION` reports 3.6.1. The npm package is published separately
  (`npm publish` at this tag); the release workflow deploys the API site only.

---

A function handed to a fill now declares itself by what it returns. The release
also removes the two statics that used to do the declaring.

## What's new

### The library

- **The return value decides.** A function passed to `createQuadrille`, `fill`,
  `rand`, `replace` or `maze` is called once, in the first cell it lands in,
  with that cell's `{ row, col }`. Return a value and every cell holds one, a
  fresh one per cell; return nothing and the cell holds the function, drawn per
  cell at draw time. `null` leaves a cell empty. The verdict is cached per
  function.
- **The classifying call is contained.** It runs against a per-sketch scratch
  surface, so a display function paints nothing while being classified, and a
  call that produced no value leaves the sketch's style state and random stream
  exactly as it found them.
- **Removed:** `Quadrille.factory` and `Quadrille.singleton`. The return rule
  replaces both; `fill(value)` still stores one instance in every cell it
  reaches, which is all `singleton` ever named.
- `Quadrille.VERSION` reports 3.6.0. The npm package is published separately
  (`npm publish` at this tag); the release workflow deploys the API site only.

---

The documentation release that follows 3.5.1. The API pages carry their video
again, the signature strip prints each surface's own parameters, and the
library's behavior is unchanged.

## What's new

### The API site

- **A video shortcode.** `{{< youtube ID "caption" >}}` renders a 16:9 poster
  that links the watch page and becomes the privacy-enhanced player on click, so
  no page's `load` waits on YouTube and nothing reaches that host before the
  reader asks. A shortcode the renderer cannot resolve fails the build instead of
  shipping as literal text. `createQuadrille(FEN)` shows Capablanca–Marshall,
  1918 inside its note again.
- **One signature per surface.** A static helper and the instance method that
  delegates to it are one page with two parameter lists, and the validator
  compares each against its own function: the strip prints
  `Quadrille.and(q1, q2, row, col)` and `q.and(other, row, col)`, not the first
  list twice. `isFilled`, `bitIndex`, `shift` and `not` read correctly for the
  same reason.
- **A browser pass that clicks.** The check drives the poster to the player, so
  the upgrade is gated rather than promised.

### The library

- No behavior change. The bundle differs from 3.5.1 only in the names of five
  instance parameters: `and`, `or`, `xor`, `diff` and `merge` call the other
  quadrille `other` instead of `q`. Every call site is positional; the surface,
  the defaults and the results are unchanged.
- `Quadrille.VERSION` reports 3.5.2. The npm package is published separately
  (`npm publish` at this tag); the release workflow deploys the API site only.
