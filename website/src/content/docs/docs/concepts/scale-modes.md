---
title: Scale Modes
description: How a screen's design resolution is derived - native, density, manual or factor.
---

A **scale mode** says how a screen's **design resolution** is derived: the size the screen takes in a design raster.

It is set per screen, in the screen inspector on the Screens tab. A screen that sets nothing uses density mode at the project's default density.

## The Four Modes

| Mode | Design resolution |
|---|---|
| **native** | The hardware resolution, untouched. |
| **density** | Physical size × a target pixel density, for example 4 px/in. |
| **manual** | Explicit pixels, optionally locked to the native aspect ratio. |
| **factor** | Native resolution × a multiplier. |

## Why Density Is the Default

With density mode every screen takes up the right share of the raster whatever its real pitch. An object drawn 100 px wide is the same physical width on a fine-pitch wall, a coarse header and a projection screen.

![The upstage wall, header and IMAG screen drawn three ways: at physical size, at native pixels, where their proportions disagree, and at design resolution at 4 px/in, where they match the physical sizes again.](../../../../assets/diagrams/native-vs-design.svg)

Example at 4 px/in:

| Screen | Physical size | Native | Design |
|---|---|---|---|
| Upstage wall (2.6 mm LED) | 12.00 × 5.00 m | 4608 × 1920 | 1890 × 788 |
| Header (3.9 mm LED) | 16.00 × 1.00 m | 4096 × 256 | 2520 × 158 |
| IMAG (projection) | 6.10 × 3.43 m | 3840 × 2160 | 960 × 540 |

## Where the Density Comes From

A density-mode screen can set its own density and unit. If it does not, it inherits them: from the design raster it is placed in, which in turn starts from the project's **Default density**.

## Rounding

**Round to even pixels** rounds each dimension to the nearest even number. It is a project default and can be set per scale spec.

## Overriding in One Raster

A [design raster](/docs/concepts/design-rasters/) can replace a screen's scaling for that raster only. The screen itself is unchanged, and other rasters still use the screen's own scale mode.
