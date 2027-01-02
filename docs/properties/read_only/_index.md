---
title: "Read Only"
weight: 1
---

Read-only properties provide insights into the quadrille's current state and cannot be directly modified:

- **[mouseRow](mouse_row/):** The row index under the mouse pointer — in `P2D` and `WEBGL` through the placement snapshot, `undefined` when the pick would be `undefined`.
- **[mouseCol](mouse_col/):** The column index under the mouse pointer — in `P2D` and `WEBGL` through the placement snapshot, `undefined` when the pick would be `undefined`.
- **[size](size/):** The total number of cells in the quadrille.
- **[order](order/):** The number of non-empty cells in the quadrille.
- **[span](span/):** The smallest axis-aligned rectangle that contains all filled cells in the quadrille.
