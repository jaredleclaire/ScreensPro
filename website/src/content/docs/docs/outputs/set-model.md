---
title: 3D View and Set Model
description: Show an imported .glb set model, or screens placed by position, on a spec sheet.
---

A spec sheet can include a **3D view** of the show.

## With a Set Model

The 3D view shows a set model when the project has one. Import a `.glb` from the 3D view section of a spec sheet.

The model is shown exactly as exported, with its own geometry, materials and textures, so screens look however they were textured in the authoring tool. The app does not retexture it.

The model belongs to the project. It is embedded in the project file and in every HTML export.

### Exporting from Blender

- Use **glTF Binary (`.glb`)**.
- Leave Draco compression off.
- Keep textures as PNG or JPEG.

Blender's Z-up scene is converted on export, so nothing needs rotating. Both Principled BSDF base color and Emission shaders (the usual choice for LED surfaces) carry across, with their image textures.

**Not supported:** Draco or meshopt compression, Basis/KTX2 textures, texture mapping nodes (bake the mapping into the UVs), animation, lights and cameras.

Textures count toward file size, so apply patterns at a reduced resolution.

## Without a Model

The view falls back to screens that have a position, set in the screen inspector and drawn as labeled rectangles over a 1 m floor grid.

Positions are measured to the center of a screen's bottom edge: X to the audience's right, Y up, Z toward the audience. With no rotation a screen faces the audience.

## In Print

In print and PDF the 3D view is a still image of the default camera.
