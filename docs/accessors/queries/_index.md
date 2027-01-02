---
title: "Queries"
weight: 1
---

These non-mutative methods provide detailed information about a given `quadrille`:

- **[search(pattern, strict)](search/):** Searches for cells that match a specific quadrille `pattern`, with an optional `strict` mode for exact matches of cell values.
- **[magnitude(row)](magnitude/):** Calculates the number of non-empty cells in the specified `row`.
- **[reach(row, col, directions)](reach/):** Returns the seed cell's reach as a number-field quadrille — `0` at the seed, steps-to-reach elsewhere, empty where out of reach; filled cells are obstacles.
- **[path(row1, col1, row2, col2, directions)](path/):** Returns a shortest path between two cells as an array of `{row, col}` steps — empty on failure, uniformly.
- **[pick(pixelX, pixelY)](pick/):** On the main `P2D` or `WEBGL` canvas, returns the board-plane `{row, col, valid, distance?}` under a logical pixel, or `undefined`.
