---
title: Pixel Map
description: A CSV of where each screen sits in the design raster and in the delivery.
---

A **pixel map** lists, for every screen in a delivery, its rectangle in the design raster and its rectangle in the delivery raster. Export it from the **Delivery** tab as CSV. Spec sheets print the same table.

![The table under the delivery on the Delivery tab: each screen, what it is packed at, its position and size in the design raster and in the delivery, and its rotation.](../../../../assets/screenshots/pixel-map-table.png)

![A delivery as printed on a spec sheet: the numbered delivery diagram and its pixel map.](../../../../assets/screenshots/spec-delivery.png)

## Columns

| Column | Meaning |
|---|---|
| `screen` | Screen name. |
| `packed_at` | `scaled` (design size) or `native`. |
| `design_x`, `design_y`, `design_w`, `design_h` | The screen's rectangle in the design raster, in pixels. |
| `delivery_x`, `delivery_y`, `delivery_w`, `delivery_h` | Where it lands in the delivery raster. Width and height are swapped when the screen is turned. |
| `rotated_90_cw` | `yes` when the packer turned the screen 90° clockwise. |

Positions are measured from the top-left corner of the raster.
