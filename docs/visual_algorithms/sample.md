---
title: "sample({options})"
weight: 3
symbol: sample
---

Sample cell as the `{r, g, b, a, total}` object literal. Used by the [sort](../sort/) algorithm. Sorting samples each distinct value once into one reusable target; for instance `LUMA` sorting is [implemented](https://github.com/objetos/p5.quadrille.js/blob/main/src/quadrille.js) as follows:

``` js
// excerpt from sort
const memory1D = this.toArray();
// ...
const weight = sample => 0.299 * sample.r + 0.587 * sample.g + 0.114 * sample.b;
const weights = new Map();
const weightOf = value => {
  let w = weights.get(value);
  if (w === undefined) {
    w = weight(this.constructor.sample({ ...params, graphics, value }));
    weights.set(value, w);
  }
  return w;
};
memory1D.sort((valueA, valueB) => weightOf(valueA) - weightOf(valueB));
```

Use this method to implement other sorting criteria of the `quadrille` cells.

> **Warning**
>
> `sample` (like [sort](../sort/)) works in the default **P2D** renderer only — not in `WEBGL`.

## Syntax

> `sample([{value, graphics, textFont, origin, options, renderer, imageDisplay, colorDisplay, booleanDisplay, numberDisplay, bigintDisplay, stringDisplay, symbolDisplay, arrayDisplay, objectDisplay, functionDisplay, tileDisplay, background, cellLength, outlineWeight, outline, textColor, textZoom}])`

## Parameters

| Param            | Description                                                                                                     |
|------------------|-----------------------------------------------------------------------------------------------------------------|
| `value`          | Any valid JavaScript value                                                                                      |
| `graphics`       | p5.Graphics: reusable target the cell is rendered into and left in place. If omitted, a temporary target is created and removed (global mode only); pass one in instance mode |
| `textFont`       | p5.Font: font used to render text cells                                                                         |
| `origin`         | String: `'corner'` or `'center'` origin handed to the displays                                                  |
| `options`        | Object: forwarded to cell-stored functions and object cells' `display` methods                                  |
| `renderer`       | String: `'p2d'` (default) or `'webgl'` for the temporary target; sampling remains a P2D operation              |
| `imageDisplay`   | Function: image filled cell drawing custom procedure. Default is [Quadrille.imageDisplay](../../p5_functions/draw_quadrille/display_fns/)   |
| `colorDisplay`   | Function: color filled cell drawing custom procedure. Default is [Quadrille.colorDisplay](../../p5_functions/draw_quadrille/display_fns/)   |
| `booleanDisplay` | Function: boolean filled cell drawing custom procedure. Default is [Quadrille.booleanDisplay](../../p5_functions/draw_quadrille/display_fns/) |
| `numberDisplay`  | Function: number filled cell drawing custom procedure. Default is [Quadrille.numberDisplay](../../p5_functions/draw_quadrille/display_fns/)   |
| `bigintDisplay`  | Function: bigint filled cell drawing custom procedure. Default is [Quadrille.bigintDisplay](../../p5_functions/draw_quadrille/display_fns/)   |
| `stringDisplay`  | Function: string filled cell drawing custom procedure. Default is [Quadrille.stringDisplay](../../p5_functions/draw_quadrille/display_fns/)   |
| `symbolDisplay`  | Function: symbol filled cell drawing custom procedure. No static default provided                                 |
| `arrayDisplay`   | Function: array filled cell drawing custom procedure. No static default provided                                 |
| `objectDisplay`  | Function: object filled cell drawing custom procedure. No static default provided                                |
| `functionDisplay` | Function: function filled cell drawing custom procedure. Default is [Quadrille.functionDisplay](../../p5_functions/draw_quadrille/display_fns/) |
| `tileDisplay`    | Function: cell contour drawing procedure. Default is [Quadrille.tileDisplay](../../p5_functions/draw_quadrille/display_fns/)                     |
| `background`     | [p5.Color](https://p5js.org/reference/p5/p5.Color/): background sampling default is `Quadrille.background`, which is set to `white` |
| `cellLength`     | Number: cell sampling length. Default is [Quadrille.cellLength](../../p5_functions/draw_quadrille/cell_length/)                |
| `outlineWeight`  | Number: edge weight. Default is [Quadrille.outlineWeight](../../p5_functions/draw_quadrille/outline_weight/). Use `0` to discard all edges |
| `outline`        | [p5.Color](https://p5js.org/reference/p5/p5.Color/): edge color. Default is [Quadrille.outline](../../p5_functions/draw_quadrille/outline/)       |
| `textColor`      | [p5.Color](https://p5js.org/reference/p5/p5.Color/): text sampling color. Default is [Quadrille.textColor](../../p5_functions/draw_quadrille/text_color/) |
| `textZoom`       | Number: text zoom level. Default is [Quadrille.textZoom](../../p5_functions/draw_quadrille/text_zoom/)                               |
