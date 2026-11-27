---
title: The Workflow
description: How screens become design rasters, deliveries and spec sheets.
---

The [home page](/#workflow) walks through this as an interactive scroll. This page is the same story in text.

![Five steps: screens with their native resolutions, a design raster laying them out, a delivery packing them tightly, the exported outputs, and the spec sheet.](../../../assets/diagrams/workflow.svg)

## 1. Screens

Start with what is physically there. Each [screen](/docs/concepts/screens/) has a physical size and a native resolution. For an LED wall both come from the tile and the tile count.

## 2. The Problem with Native Pixels

Screens do not agree on how big a pixel is. In the demo show, a 6 m IMAG projection screen (3840 × 2160) has nearly as many pixels across as the 12 m LED wall (4608 × 1920), and the 16 m header (4096 wide) has fewer than the wall beneath it. If content were designed across native pixels, an object that looks right on one screen would be the wrong size on the next.

![The upstage wall, header and IMAG screen drawn three ways: at physical size, at native pixels, where their proportions disagree, and at design resolution, where they match the physical sizes again.](../../../assets/diagrams/native-vs-design.svg)

## 3. Scale Modes

A [scale mode](/docs/concepts/scale-modes/) says how a screen's **design resolution** is derived. The default, *density*, multiplies physical size by a target pixel density. At 4 px/in the 12 m wall becomes 1890 × 788 and a 6 m IMAG screen 960 × 540: each takes its true share of the picture.

## 4. Design Raster

A [design raster](/docs/concepts/design-rasters/) lays the screens out, at design resolution, as one canvas. This is what designers and animators work in.

![The Design tab with the demo show's Primary Design raster: six screens laid out as on stage.](../../../assets/screenshots/design-raster.png)

## 5. Delivery

A [delivery](/docs/concepts/deliveries/) packs a design raster as tightly as possible. It is the frame that gets rendered and handed over. Screens can be packed at design size or native resolution, and can be turned 90° to save space.

![The Delivery tab with the demo show's Primary Delivery: the same six screens packed into a 2520 × 1486 frame, with each one's position in the design raster and in the delivery listed below.](../../../assets/screenshots/delivery.png)

## 6. Mapping

Each screen now has a position in the design raster and a position in the delivery. ScreensPro exports that mapping as a [pixel map](/docs/outputs/pixel-map/), as [ST maps](/docs/outputs/st-maps/), as an [After Effects script](/docs/outputs/after-effects/) and as [test patterns](/docs/outputs/patterns/).

![The delivery test pattern: each screen as a checker in its own color, labeled with its name, design and native resolution, and its position in the delivery.](../../../assets/screenshots/pattern-delivery.png)

## 7. Spec Sheet

A [spec sheet](/docs/concepts/spec-sheets/) tells everyone what to make and how to deliver it. [Revisions](/docs/concepts/revisions/) record what changed each time it is sent out.

![The Specs tab: the sheet editor on the left and the printable spec sheet on the right, with its summary and 3D view.](../../../assets/screenshots/spec.png)
