---
title: 3D Tab and Set Model
description: Import a .glb set model on the 3D tab, put screens' test patterns on it, and show it on spec sheets.
---

The **3D** tab holds the project's set model, and a spec sheet can include a **3D view** of it.

## With a Set Model

Import a `.glb` on the 3D tab. **Replace** swaps in a new export and keeps the surfaces set by hand; **Remove** takes the model out of the project.

The model is shown as exported, with its own geometry, materials and textures, except for surfaces that show a screen's test pattern:

- **As authored**: texture screens in the 3D tool, for example with the PNGs from the [Patterns](/docs/outputs/patterns/) tab.
- **Matched to screens**: name a surface's material or object after a screen, give it UVs that fill the image, and it shows that screen's native test pattern, kept up to date as the screen changes. Surfaces can also be set to a screen by hand in the surface table.

The naming and UV rules are in [Preparing a Set Model](/docs/outputs/preparing-a-set-model/).

The model belongs to the project. It is embedded in the project file and in every HTML export, along with the patterns on its surfaces.

### Exporting from Blender

- Use **glTF Binary (`.glb`)**.
- Leave Draco compression off.
- Keep textures as PNG or JPEG.
- Keep UVs and materials in the export, so surfaces can be matched to screens.

Blender's Z-up scene is converted on export, so nothing needs rotating. Both Principled BSDF base color and Emission shaders (the usual choice for LED surfaces) carry across, with their image textures.

**Not supported:** Draco or meshopt compression, Basis/KTX2 textures, texture mapping nodes (bake the mapping into the UVs), animation, lights and cameras.

Textures count toward file size, so apply patterns at a reduced resolution, or let ScreensPro draw them by matching names.

## Without a Model

The 3D tab and spec sheet 3D views fall back to screens that have a position, set in the screen inspector and drawn as labeled rectangles over a 1 m floor grid.

Positions are measured to the center of a screen's bottom edge: X to the audience's right, Y up, Z toward the audience. With no rotation a screen faces the audience.

## In Print

In print and PDF the 3D view is a still image of the default camera.
