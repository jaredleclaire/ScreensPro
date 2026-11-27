---
title: ST Maps
description: 32-bit float EXR maps that convert between the design and delivery layouts.
---

An **ST map** is an image whose red and green channels say where each output pixel comes from in a source image. Compositing tools use it to rearrange pixels.

A delivery can export two ST maps as ZIP-compressed 32-bit float EXR:

- **Design → delivery**, at delivery size: apply it to a design render to produce the delivery.
- **Delivery → design**, at design size: apply it to a delivery to unpack it into the design layout.

![The ST maps panel on the Delivery tab: the two convention settings and the two export buttons.](../../../../assets/screenshots/st-maps-panel.png)

## Channels

Red is U, green is V, and alpha is 1 inside screens and 0 in the gaps.

## Conventions

The defaults follow Nuke's STMap node:

- V = 0 at the bottom.
- 0 to 1 spans the image edges, so pixel centers sit at (x + 0.5) / width.

Both can be changed for tools that expect otherwise.

## Checking a Tool's Convention

Apply the design → delivery map to the design pattern PNG and compare the result with the delivery pattern PNG. If they match, the tool reads the map the way it was written.

## Verification

The writer was verified against OpenImageIO, which reads these files and reproduces the mapping exactly with:

```bash
oiiotool design.exr stmap.exr --st_warp:filter=box:flip_t=1 -o delivery.exr
```
