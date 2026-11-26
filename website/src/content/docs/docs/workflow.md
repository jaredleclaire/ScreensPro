---
title: The workflow
description: How screens become design rasters, deliveries and spec sheets.
---

The [home page](/#workflow) walks through this as an interactive scroll. This page is the same story in text.

## 1. Screens

Start with what is physically there. Each [screen](/docs/concepts/screens/) has a physical size and a native resolution. For an LED wall both come from the tile and the tile count.

## 2. The problem with native pixels

Screens do not agree on how big a pixel is. In the demo show, a 6 m IMAG projection screen (3840 × 2160) has nearly as many pixels across as the 12 m LED wall (4608 × 1920), and the 16 m header (4096 wide) has fewer than the wall beneath it. If content were designed across native pixels, an object that looks right on one screen would be the wrong size on the next.

## 3. Scale modes

A [scale mode](/docs/concepts/scale-modes/) says how a screen's **design resolution** is derived. The default, *density*, multiplies physical size by a target pixel density. At 4 px/in the 12 m wall becomes 1890 × 788 and a 6 m IMAG screen 960 × 540: each takes its true share of the picture.

## 4. Design raster

A [design raster](/docs/concepts/design-rasters/) lays the screens out, at design resolution, as one canvas. This is what designers and animators work in.

## 5. Delivery

A [delivery](/docs/concepts/deliveries/) packs a design raster as tightly as possible. It is the frame that gets rendered and handed over. Screens can be packed at design size or native resolution, and can be turned 90° to save space.

## 6. Mapping

Each screen now has a position in the design raster and a position in the delivery. ScreensPro exports that mapping as a [pixel map](/docs/outputs/pixel-map/), as [ST maps](/docs/outputs/st-maps/), as an [After Effects script](/docs/outputs/after-effects/) and as [test patterns](/docs/outputs/patterns/).

## 7. Spec sheet

A [spec sheet](/docs/concepts/spec-sheets/) tells everyone what to make and how to deliver it. [Revisions](/docs/concepts/revisions/) record what changed each time it is sent out.
