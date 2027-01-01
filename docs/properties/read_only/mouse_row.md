---
title: "mouseRow"
weight: 1
symbol: mouseRow
---

Read-only property for the quadrille row under the current mouse, computed against where the quadrille was **last drawn**.

> **Warning**
>
> 1. `mouseRow` uses the placement and `cellLength` of the last [drawQuadrille](../../../p5_functions/draw_quadrille/): before any draw, `P2D` origin defaults apply (`0, 0, Quadrille.cellLength`), and `WEBGL` has no placement, so it is `undefined`.
> 2. It is not constrained to [0..[height](../../read_write/height/)] — guard with [isValid](../../../accessors/cell_contents/is_valid/); in `WEBGL` it is also `undefined` when [pick](../../../accessors/queries/pick/) would be `null`.
> 3. `P2D` is the [screenRow](../../../accessors/queries/screen_row/) division; `WEBGL` is the board-plane query of [pick](../../../accessors/queries/pick/) against the placement and the current mouse.

## Example

```js
'use strict';
Quadrille.cellLength = 50;
let quadrille;

function setup() {
  createCanvas(8 * Quadrille.cellLength, 8 * Quadrille.cellLength);
  quadrille = createQuadrille(8, 4);
}

function draw() {
  background('#6495ED');
  drawQuadrille(quadrille);
  text('mouseRow: ' + quadrille.mouseRow, 20, 20);
}
```

> **WEBGL note**
>
> In `WEBGL` the property is the same board-plane query as `pick`, against the placement snapshot. A board shown through a framebuffer texture needs `place()` at its board frame; see the [framebuffer-face example on pick](../../../accessors/queries/pick/#framebuffer-face) — the same sketch shows `pick`, `mouseRow` and `mouseCol`.

## Syntax

> P2D: `number = quadrille.mouseRow`
>
> WEBGL: `number | undefined = quadrille.mouseRow`
