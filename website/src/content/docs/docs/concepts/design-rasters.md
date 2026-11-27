---
title: Design Rasters
description: Screens at their design resolution, laid out for content production.
---

A **design raster** is screens at their design resolution, laid out as one canvas for content production. It is what designers and animators work in.

A project can have several design rasters, for example one per stage area or one per content team.

## Layout

On the **Design** tab:

- Tick the screens the raster should include.
- Drag screens into place. They snap to each other and to the raster's edges.
- Align selected screens by an edge or center, or lay every screen out in a row.

The editor warns when a screen overlaps another or sits outside the raster.

![The Design tab: the screens in the raster ticked on the left, the layout in the middle, and the raster's size, density and size settings on the right.](../../../../assets/screenshots/design-raster.png)

## Laying Out From the Set

When the project has a [set model](/docs/outputs/set-model/) with screen surfaces on it, the Design tab can start the layout for you:

- **Lay out from set** places each screen where it sits in a front view of the set, at the raster's density. **Create from set front view** does the same for a new raster.
- **Show set front view** draws that view behind the screens, with a dashed outline where each screen sits, so you can adjust the layout by hand. It is only a guide: it does not appear in patterns, deliveries or spec sheets. **Line up** moves it to match the screens as they are laid out now.

Each screen is found by the surfaces that show it on the set model. The front view looks straight at the stage and ignores depth, so a screen turned to the side comes out narrower than it really is and may overlap its neighbours. Screens with no place in the set go in a row underneath.

![The Design tab with Show set front view on: the front of the set model drawn behind the screens, with a dashed outline where each screen sits.](../../../../assets/screenshots/design-set-front-view.png)

Each screen's center goes where the set has it, at the screen's own design size. A screen that does not follow the raster's density (native, manual or factor scaling) keeps its spacing, but its size will not match the set.

## Raster Size

A raster either **fits its content** or has a **fixed size** in pixels. Trimming resizes a fixed raster to the outline of its screens while keeping their layout.

## Density

Each design raster has its own density, unit and rounding, which start from the project defaults. Screens in density mode that do not set their own density follow the raster's.

## Per-Raster Scaling

A raster can replace one screen's [scale mode](/docs/concepts/scale-modes/) for that raster only. Use it when a screen needs different treatment in one layout without changing the screen everywhere.

## What Comes Next

A design raster is the source for one or more [deliveries](/docs/concepts/deliveries/), and can be exported as a [test pattern](/docs/outputs/patterns/).
