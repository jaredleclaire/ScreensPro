---
title: Test Patterns
description: Native, design and delivery PNGs with mattes, downloaded as a ZIP.
---

The **Patterns** tab generates test patterns: labeled images for checking mapping, geometry and orientation on the real system.

![The Patterns tab: the images to make and the pattern elements on the left, and a preview of each pattern with a PNG download button.](../../../../assets/screenshots/patterns.png)

## Images to Make

- **Native**: one image per screen at its native resolution.
- **Design**: each design raster, with every screen in place.
- **Delivery**: each delivery, as packed.
- **Mattes**: white where a screen is and black elsewhere. One is made for each image ticked above.

Download images one at a time, or all of them as a single ZIP. A **Version** number can be added to file names, for example `_v01`.

## What a Pattern Shows

Each element can be switched on or off:

- a checker that alternates two shades per tile (real tiles for LED walls)
- the column and row number in each tile
- guides: corner-to-corner diagonals, a center cross and a circle, for checking geometry
- a one-pixel white border on the outermost pixels
- the screen's name and sizes
- in rasters, a mark on each screen's top-left corner with its position
- the project logo

Each screen uses its own color, the same in every image, so a mapping can be checked by eye. The area around screens can be made transparent.

![The native test pattern for the upstage wall: a blue checker of its tiles, each numbered, with diagonals, a circle, its name and its sizes. Removed tiles are cut out of the top corners.](../../../../assets/screenshots/pattern-native.png)

![The design raster test pattern: every screen in place in its own color, each marked with its position.](../../../../assets/screenshots/pattern-design.png)

![The delivery test pattern: the same screens packed, each labeled with its design and native resolution and its position in the delivery.](../../../../assets/screenshots/pattern-delivery.png)

## Font

Pattern text is set in [JetBrains Mono](https://www.jetbrains.com/lp/mono/), bundled with the app so patterns render identically on every machine.
