---
title: "recordPlacement()"
weight: 6
symbol: recordPlacement
---

Records this quadrille's current main-canvas placement for [pick(pixelX, pixelY)](../../accessors/queries/pick/) and the [mouseRow](../../properties/read_only/mouse_row/)/[mouseCol](../../properties/read_only/mouse_col/) getters. Call it at the board frame when the sketch, not [drawQuadrille](../../p5_functions/draw_quadrille/), places the board — a board shown through a framebuffer texture. In `WEBGL` it records copies of the board-local model, view and projection matrices, the cell length and the camera eye; in `P2D` it records the current world-to-screen transform and the cell length. Either record replaces the quadrille's previous placement. A direct main-canvas [drawQuadrille](../../p5_functions/draw_quadrille/) in `P2D` or `WEBGL` captures this automatically.

> **Warning**
>
> Main-canvas only, `P2D` and `WEBGL`. A `WEBGL` renderer with an active framebuffer, or a renderer that is neither `P2D` nor `WEBGL`, warns and leaves the last placement unchanged. A board drawn inside a `p5.Graphics` is unsupported: `recordPlacement()` sees only the p5 instance's renderer.

## Framebuffer face

A board shown through a framebuffer texture is placed by the sketch at its board frame: `recordPlacement()` records that frame, then `pick()` and the mouse getters use it.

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
  board.recordPlacement();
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
> `recordPlacement()` draws nothing, touches no cell and returns the quadrille (**chainable**). The board's cell length is the face plane's local cell spacing (1:1 texture-to-face pixels); a scaled face plane is outside the contract.

## Syntax

> `quadrille.recordPlacement()`
