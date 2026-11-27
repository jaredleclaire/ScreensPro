---
title: Screens
description: LED walls, projection surfaces and monitors, with their native resolution and physical size.
---

A **screen** is an LED wall, a projection surface or a monitor. Every screen has a **native resolution** (the pixels the hardware really has) and a **physical size**.

:::caution
Screens in ScreensPro are for planning content, not hardware. Do not use them for technical or structural planning, such as rigging, weight, loads, power or data. See [Not a Technical Planning Tool](/docs/reference/license/#not-a-technical-planning-tool).
:::

## Kinds of Screen

| Kind | How its size is entered |
|---|---|
| **LED** | A tile spec (pixels and millimeters per tile) × a tile count (columns × rows). Resolution and physical size are derived. |
| **Projection** | Resolution and physical size entered directly. |
| **Monitor** | Resolution and physical size entered directly. |

Physical dimensions are stored in millimeters and shown in the unit chosen in the project settings.

![The Screens tab as a gallery: a card for each screen with its outline at physical scale, type, native resolution, physical size and design resolution.](../../../../assets/screenshots/screens-gallery.png)

## LED Walls

Pick a tile and say how many columns and rows. The app ships with common presets (for example 2.6 mm, 500 × 500 mm, 192 × 192 px), and the tile's figures can be edited.

Tiles can be **removed** from a wall, for doorways, steps and shaped walls. The wall's resolution and physical size still describe the full rectangle of columns × rows.

![The screen inspector for the upstage wall: its figures, the 2.6 mm tile, 24 × 10 tiles, and a tile map with 12 tiles removed from the top corners.](../../../../assets/screenshots/screens-inspector.png)

## Pixel Pitch

**Pixel pitch** is the distance between neighboring pixels. It is the reason two screens with a similar pixel count can be very different sizes, and the reason content is not designed at native resolution across a whole show. [Scale modes](/docs/concepts/scale-modes/) deal with that.

## Name, Color, Tags and Notes

- Each screen has an identifying **color**, used wherever the screen appears: rasters, patterns and spec sheets. It makes a mapping checkable by eye.
- **Tags** group screens (for example `stage`, `imag`). Deliveries can select screens by tag.
- **Notes** are free text.

Where a screen sits in the venue comes from the [set model](/docs/outputs/set-model/), not from the screen itself.

## Scaling

Each screen carries its own [scale mode](/docs/concepts/scale-modes/), set in the inspector on the Screens tab.
