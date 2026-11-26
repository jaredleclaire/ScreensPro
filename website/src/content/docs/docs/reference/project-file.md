---
title: Project File
description: What a ScreensPro project file contains.
---

A project is a single JSON file. **Save** downloads it and **Open…** loads it. Nothing is stored on a server.

## What Is Inside

| Key | Contents |
|---|---|
| `schema` | `screenspro/1` |
| `name` | Project name. |
| `settings` | Default density and unit, rounding, and the display unit. |
| `screens` | Every screen: kind, sizes, tags, color, notes, optional position and scale mode. |
| `designRasters` | Each raster's density, size, the screens placed in it, and where the set's front view sits in it once recorded. |
| `deliveries` | Each delivery's design raster, screen list and packing settings. |
| `specSheets` | Each sheet's sections, chosen deliveries and issued revisions. |
| `model` | The 3D set model (`.glb`, base64), with its surfaces set by hand and whether names are matched, or `null`. |
| `logo` | The project logo (PNG data URL), or `null`. |

## Derived, Not Stored

Packed delivery layouts, design resolutions and pixel maps are not stored. They are worked out from the screens, rasters and settings every time, so they cannot go out of date.

Scale modes are stored as intent ("density", "factor 0.5") and resolved on demand. Changing a screen or a target density flows through everywhere.

## Units

Physical dimensions are stored in millimeters. Positions in rasters are in pixels from the top-left corner.

## Autosave

The app also autosaves the current project in the browser. A set model is autosaved to IndexedDB because it is too large for localStorage. Autosave is per browser and per machine: use **Save** to move a project or keep a copy.

## Source of Truth

The schema is defined in `src/core/types.ts` in the ScreensPro repository.
