---
title: "mouseCol"
weight: 2
symbol: mouseCol
---

Read-only property for the quadrille column under the current mouse, computed against where the quadrille was **last drawn**.

> **Warning**
>
> 1. `mouseCol` uses the placement and `cellLength` of the last [drawQuadrille](../../../p5_functions/draw_quadrille/) or [recordPlacement()](../../../mutators/record_placement/): before a placement exists it is `undefined`, in both `P2D` and `WEBGL`.
> 2. It is not constrained to [0..[width](../../read_write/width/)] — guard with [isValid](../../../accessors/cell_contents/is_valid/); it is also `undefined` when [pick](../../../accessors/queries/pick/) would be `undefined`.
> 3. Both `P2D` and `WEBGL` use the board-plane query of [pick](../../../accessors/queries/pick/) against the placement and the current mouse. `valid` on a `pick` result carries the same bounds verdict.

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

> **Note**
>
> In both renderers the property uses the same placement snapshot as `pick`. A board shown through a framebuffer texture needs [recordPlacement()](../../../mutators/record_placement/) at its board frame; see the [framebuffer-face example on recordPlacement](../../../mutators/record_placement/#framebuffer-face) — the same sketch shows `pick`, `mouseRow` and `mouseCol`.

## Syntax

> `number | undefined = quadrille.mouseCol`
