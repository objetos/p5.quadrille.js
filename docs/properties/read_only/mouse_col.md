---
title: "mouseCol"
weight: 2
symbol: mouseCol
---

Read-only property for the quadrille column under the current mouse, computed against where the quadrille was **last drawn**.

> **Warning**
>
> 1. `mouseCol` uses the placement and `cellLength` of the last [drawQuadrille](../../../p5_functions/draw_quadrille/): before any draw, `P2D` origin defaults apply (`0, 0, Quadrille.cellLength`), and `WEBGL` has no placement, so it is `undefined`.
> 2. It is not constrained to [0..[width](../../read_write/width/)] — guard with [isValid](../../../accessors/cell_contents/is_valid/); in `WEBGL` it is also `undefined` when [pick](../../../accessors/queries/pick/) would be `null`.
> 3. `P2D` is the [screenCol](../../../accessors/queries/screen_col/) division; `WEBGL` is the board-plane query of [pick](../../../accessors/queries/pick/) against the placement and the current mouse.

## Example

```js
'use strict';
Quadrille.cellLength = 50;
let quadrille;

function setup() {
  createCanvas(8 * Quadrille.cellLength, 8 * Quadrille.cellLength);
  quadrille = createQuadrille(4, 8);
}

function draw() {
  background('#6495ED');
  drawQuadrille(quadrille);
  text('mouseCol: ' + quadrille.mouseCol, 20, 20);
}
```

> **WEBGL note**
>
> In `WEBGL` the property is the same board-plane query as `pick`, against the placement snapshot. A board shown through a framebuffer texture needs `place()` at its board frame; see the [framebuffer-face example on pick](../../../accessors/queries/pick/#framebuffer-face) — the same sketch shows `pick`, `mouseRow` and `mouseCol`.

## Syntax

> P2D: `number = quadrille.mouseCol`
>
> WEBGL: `number | undefined = quadrille.mouseCol`
