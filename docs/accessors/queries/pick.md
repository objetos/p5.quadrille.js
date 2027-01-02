---
title: "pick(pixelX, pixelY)"
weight: 8
symbol: pick
---

Returns the board-plane cell under a logical canvas pixel on the main `P2D` or `WEBGL` canvas — `{ row, col, valid, distance? }` or `undefined`. `pick` reads the **placement snapshot** the last [drawQuadrille](../../../p5_functions/draw_quadrille/) or [recordPlacement()](../../../mutators/record_placement/) recorded. In `WEBGL` the snapshot holds the board-local model, view and projection matrices, the cell length and the camera eye; in `P2D` it holds the world-to-screen transform and the cell length. `pick` unprojects the near and far clip points through the snapshot's lazy inverse and intersects the board's local `z = 0` plane in WEBGL, or inverts the 2D transform in P2D; the local hit divided by the captured `cellLength` is the cell. [clone()](../../instance_creators/clone/) shares the snapshot; a new draw or `recordPlacement()` replaces it.

`row` and `col` are **unclamped** board-plane indices — that lets a caller place another quadrille relative to the queried one. `valid` is [isValid(row, col)](../../cell_contents/is_valid/): true only inside the board. Empty cells are valid. `distance` (WEBGL only) is the world-space camera-eye distance, not the distance along the ray. The pixel is logical (`mouseX`/`mouseY` space), independent of `pixelDensity`. [mouseRow](../../../properties/read_only/mouse_row/) and [mouseCol](../../../properties/read_only/mouse_col/) use the same snapshot.

> **Warning**
>
> Main-canvas only: `P2D` and `WEBGL`. Picking in a `p5.Graphics` or a framebuffer's own coordinates is outside the contract. `pick` returns `undefined` silently when the renderer is neither `P2D` nor `WEBGL`, there is no placement of that kind, the inverse is `null`, `w` is non-finite or near zero, the plane is parallel to the ray, or the hit lies outside `[0, 1]` along the near-to-far segment.

## Example

(move the mouse over the tilted board: `pick` follows the transform, not the 2D pixels)
```js
'use strict';
Quadrille.cellLength = 50;
let board;
let font;

async function setup() {
  createCanvas(6 * Quadrille.cellLength, 5 * Quadrille.cellLength, WEBGL);
  board = createQuadrille(6, 5);
  board.fill(2, 3, 9);
  board.fill(0, 1, 4);
  font = await loadFont('/fonts/noto_sans.ttf');
  textFont(font);
}

function draw() {
  background('#0b1021');
  push();
  translate(0, 0, -200);
  rotateX(-0.25);
  rotateY(0.3);
  drawQuadrille(board, { origin: CORNER });
  const hit = board.pick(mouseX, mouseY);
  const valid = hit?.valid;
  if (valid) {
    push();
    translate(-width / 2 + hit.col * Quadrille.cellLength,
              -height / 2 + hit.row * Quadrille.cellLength);
    noFill();
    stroke('magenta');
    strokeWeight(4);
    rect(0, 0, Quadrille.cellLength, Quadrille.cellLength);
    pop();
  }
  pop();
  push();
  translate(-width / 2 + 12, -height / 2 + 30);
  noStroke();
  fill(255);
  textSize(14);
  text(valid
    ? `${hit.row}, ${hit.col} — ${hit.distance.toFixed(1)} px from the eye · mouseRow ${board.mouseRow}, mouseCol ${board.mouseCol}`
    : 'off the board', 0, 0);
  pop();
}
```

## P2D example

(move the mouse over the rotated board: the placement is the 2D transform, not the raw pixels)
```js
'use strict';
Quadrille.cellLength = 50;
let board;

function setup() {
  createCanvas(420, 420);
  board = createQuadrille(6, 5);
  board.fill(0, 1, 4);
  board.fill(2, 3, 9);
}

function draw() {
  background('#0b1021');
  push();
  translate(width / 2, height / 2);
  rotate(-0.22);
  translate(-3 * Quadrille.cellLength, -2.5 * Quadrille.cellLength);
  drawQuadrille(board);
  const hit = board.pick(mouseX, mouseY);
  if (hit?.valid) {
    noFill();
    stroke('magenta');
    strokeWeight(4);
    rect(hit.col * Quadrille.cellLength, hit.row * Quadrille.cellLength,
         Quadrille.cellLength, Quadrille.cellLength);
  }
  pop();
  noStroke();
  fill(255);
  textSize(14);
  text(hit ? (hit.valid ? `${hit.row}, ${hit.col}` : 'off the board') : 'no placement', 12, 28);
}
```

> **Note**
>
> The snapshot is taken once per draw, before the cells; a camera move, a 2D transform change or a surrounding `push()`/`pop()` does not change it until the next draw (or `recordPlacement()`), nor does a later change of the live cell length.

## Framebuffer face

A board shown through a framebuffer texture is placed by the sketch at its board frame: [recordPlacement()](../../../mutators/record_placement/) records that frame, then `pick()` and the mouse getters use it. The [runnable example on recordPlacement()](../../../mutators/record_placement/#framebuffer-face) shows the same sketch with `pick`, `mouseRow` and `mouseCol`.

## Syntax

> `hit = quadrille.pick(pixelX, pixelY)`

## Parameters

| Param    | Description                                                                    |
|----------|--------------------------------------------------------------------------------|
| `pixelX` | Number: logical canvas x-coordinate, in `mouseX` space                          |
| `pixelY` | Number: logical canvas y-coordinate, in `mouseY` space                          |
