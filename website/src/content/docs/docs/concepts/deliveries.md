---
title: Deliveries
description: A design raster packed as tightly as possible, with each screen at its scaled or native size.
---

A **delivery** is a design raster packed as tightly as possible. It is the frame that is rendered and handed over.

The packed layout is always derived from the design raster, the chosen screens and the packing settings. Change any of them and the delivery repacks; it never goes stale.

![The Delivery tab: the delivery's screens and packing settings on the left, the packed layout in the middle, and each screen's position in the design raster and in the delivery below.](../../../../assets/screenshots/delivery.png)

## Which Screens

A delivery covers every screen in its design raster, or only the ones ticked in its screen list. Type and tag buttons select several at once.

- Set to **every screen**, a delivery also picks up screens added to the raster later.
- With a **list**, it covers exactly those screens. A screen added later stays out until it is ticked.

## Packing Settings

| Setting | Effect |
|---|---|
| **Pack screens at** | Each screen's design (scaled) size or its native resolution. Can be set per screen. |
| **Padding (px)** | Gap left between screens. |
| **Align to (px)** | Positions snap to multiples of this many pixels. |
| **Rotation** | Lets the packer turn screens 90° clockwise to save space. Can be locked off per screen. |

Packing is automatic. The packer prefers layouts with fewer turned screens, because rotation costs work downstream.

## Scaled or Native

A screen packed at its **scaled** size is delivered at design resolution. A screen packed at **native** is scaled from its design size to its hardware resolution inside the delivery, so it plays back pixel for pixel.

## Exports

From the **Delivery** tab:

- [Pixel Map](/docs/outputs/pixel-map/) (CSV)
- [ST Maps](/docs/outputs/st-maps/) (EXR), in both directions
- [After Effects Script](/docs/outputs/after-effects/)

Delivery [test patterns](/docs/outputs/patterns/) are made on the Patterns tab, and deliveries are documented by [spec sheets](/docs/concepts/spec-sheets/).
