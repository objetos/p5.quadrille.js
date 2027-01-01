---
title: "pick(pixelX, pixelY)"
weight: 8
symbol: pick
---

Returns the board-plane cell under a logical canvas pixel on the main `WEBGL` canvas — `{ row, col, distance }` or `null`. `pick` reads the **placement snapshot** the last [drawQuadrille](../../../p5_functions/draw_quadrille/) captured (or `place()` recorded): copies of the board-local model, view and projection matrices, the cell length and the camera eye at the board frame — after the origin and x/y translations and before the cells. It unprojects the near and far clip points through the snapshot's lazy inverse, intersects the board's local `z = 0` plane, and divides the hit by the captured `cellLength`. [clone()](../../instance_creators/clone/) shares the snapshot; a new capture replaces it.

`row` and `col` are **unclamped** — guard with [isValid](../../cell_contents/is_valid/). `distance` is the world-space camera-eye distance, not the distance along the ray. The pixel is logical (`mouseX`/`mouseY` space), independent of `pixelDensity`. [mouseRow](../../../properties/read_only/mouse_row/) and [mouseCol](../../../properties/read_only/mouse_col/) use the same snapshot.

> **Warning**
>
> Main-canvas `WEBGL` only: `P2D` keeps [screenRow](../screen_row/), [screenCol](../screen_col/) and the 2D getters; picking in a `p5.Graphics` or a framebuffer's own coordinates is outside the contract. `pick` returns `null` silently when the renderer is not `RendererGL`, there is no placement, the inverse is `null`, `w` is non-finite or near zero, the plane is parallel to the ray, or `t` is outside `[0, 1]`.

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
  const valid = hit && board.isValid(hit.row, hit.col);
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

> **Note**
>
> The snapshot is taken once per draw, before the cells; a camera move or a surrounding `push()`/`pop()` does not change it until the next draw (or `place()`), nor does a later change of the live cell length.

## Framebuffer face

A board shown through a framebuffer texture is placed by the sketch at its board frame: `place()` records that frame, then `pick()` and the mouse getters use it.

```js
'use strict';
Quadrille.cellLength = 32;
const SIDE = 5 * Quadrille.cellLength;
let board;
let face;
let font;

async function setup() {
  createCanvas(420, 420, WEBGL);
  board = createQuadrille(5, 5).fill(1, 1, 9).fill(3, 2, 4);
  face = createFramebuffer({ width: SIDE, height: SIDE, density: 1 });
  font = await loadFont('/fonts/noto_sans.ttf');
  textFont(font);
}

function draw() {
  background('#0b1021');
  // the board's own draw: inside the framebuffer, under its own camera
  face.begin();
  background('#132');
  drawQuadrille(board, { x: -SIDE / 2, y: -SIDE / 2 });
  face.end();
  // the face draw: the sketch owns the transform and places the board at its frame
  push();
  translate(0, 0, -160);
  rotateX(-0.25);
  rotateY(0.3);
  texture(face);
  push();
  translate(-SIDE / 2, -SIDE / 2);
  board.place();
  pop();
  noStroke();
  plane(SIDE, SIDE);
  pop();
  const hit = board.pick(mouseX, mouseY);
  push();
  translate(-width / 2 + 12, -height / 2 + 28);
  noStroke();
  fill(255);
  textSize(12);
  text(hit
    ? `pick ${hit.row}, ${hit.col} · mouseRow ${board.mouseRow}, mouseCol ${board.mouseCol}`
    : 'no pick', 0, 0);
  pop();
}
```

> **Note**
>
> `place()` draws nothing and returns the quadrille. It is main-canvas `WEBGL` only, with no active framebuffer; otherwise it warns and leaves the last placement unchanged. The board's cell length is the face plane's local cell spacing (1:1 texture-to-face pixels); a scaled face plane is outside the contract.

## Syntax

> `hit = quadrille.pick(pixelX, pixelY)`

## Parameters

| Param    | Description                                                                    |
|----------|--------------------------------------------------------------------------------|
| `pixelX` | Number: logical canvas x-coordinate, in `mouseX` space                          |
| `pixelY` | Number: logical canvas y-coordinate, in `mouseY` space                          |
