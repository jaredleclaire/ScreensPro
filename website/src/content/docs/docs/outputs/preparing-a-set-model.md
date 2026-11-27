---
title: Preparing a Set Model
description: How to name and UV map a model's screen surfaces so ScreensPro can put each screen's test pattern on them.
---

A set model is made in Blender or another 3D tool and imported on the **3D** tab. Its screens can be shown in either of two ways, and one model can use both:

- **As authored.** Texture the screens in the 3D tool, for example with the PNGs from the [Patterns](/docs/outputs/patterns/) tab, and they are shown exactly as exported.
- **Matched to screens.** Name each screen surface after a screen in the project and give it UVs that fill the image. ScreensPro then draws that screen's native test pattern on it, and redraws it whenever the screen or the pattern options change.

Everything below is about the second way. A surface that does not match a screen is shown as authored.

## Surfaces

A surface is one object's use of one material. A screen that is a single object with one material is one surface. An object with several materials, say an LED face and a black frame, has one surface for each, so the face can show a pattern while the frame stays as authored.

The surface table on the 3D tab lists every surface in the model, with its object name, material name, what it shows and how well its UVs suit a pattern.

![The surface table for the demo set model: objects named SCR_Header, SCR_IMAG_Left and so on, each matched to its screen by object name, with UVs that fill the image.](../../../../assets/screenshots/model-surfaces.png)

## Naming

A surface shows a screen's pattern when its **material name** or its **object name** matches the screen's name. The material is checked first, then the object.

Names are compared loosely:

- case does not matter
- spaces, underscores, dashes, dots and other punctuation are ignored
- Blender's duplicate suffix (`.001`, `.002` ...) at the end is ignored
- an `SCR` or `Screen` prefix is ignored when it is set off by a space, underscore, dash, dot or colon

So the screen **Upstage wall** is matched by any of these:

| Name in the model | Why it matches |
|---|---|
| `Upstage wall` | Same name. |
| `Upstage_Wall` | Case and underscores are ignored. |
| `upstage-wall.001` | Dashes and the duplicate suffix are ignored. |
| `SCR_Upstage_Wall` | The `SCR_` prefix is ignored. |
| `Screen: Upstage Wall` | The `Screen:` prefix is ignored. |

`Scrim` still means "scrim": a prefix only counts when it is set off from the rest of the name.

### Material Name or Object Name

Use **material names** when each screen has its own material. The surface can then be any object, called anything.

Use **object names** when every screen shares one material, say `LED`. Each screen object is then named after its screen. This is the usual Blender setup, since object names are what the Outliner shows.

If two screens' names compare the same, only one of them can be matched by name. Give them names that differ by more than case or punctuation, or set their surfaces by hand.

### Setting Surfaces by Hand

Any surface can also be set by hand in the surface table, to a screen or to **As authored**. A surface set by hand ignores its name. Setting it back to **Automatic** returns it to name matching.

Surfaces set by hand are remembered by object and material name, so they survive importing a new export of the model with **Replace**, as long as those names have not changed. If the screen a surface was set to is deleted, the surface goes back to name matching.

To work by hand only, untick **Match surfaces to screens by name**.

## UV Mapping

A pattern is drawn across the whole UV square, from 0 to 1 in both directions. For it to show correctly on a screen surface:

- **The face fills the UV square.** The UVs should run from one edge of the square to the other in both directions, with no margin.
- **It is upright.** In Blender's UV editor, the top edge of the screen is at the top of the square and its left edge, as the audience sees it, is on the left.
- **It is not mirrored.** A mirrored layout shows the screen name backwards.
- **The proportions match.** The pattern is stretched to the surface, so a surface with a different aspect ratio from the screen shows a squashed pattern.

### A Flat Screen in Blender

1. Select the screen object and go into Edit Mode.
2. Look at the screen from the front, from where the audience is.
3. Select its front faces and choose **UV > Project from View (Bounds)**.

**Bounds** stretches the projection to fill the square, and projecting from the audience's view keeps it upright and unmirrored.

### Curved and Folded Screens

Unwrap the screen so it lies flat, with the edge the audience sees as the top at the top, then scale it to fill the square. For a curved wall built from quads, **Follow Active Quads** gives an even unwrap.

### A Screen Made of Several Objects

A wall built as several objects, one per section, can still show one pattern. Name each object after the screen (Blender's `.001` suffixes are ignored), and lay out each section's UVs over its own part of the square, so that together they fill it. The surface table warns that each section covers only part of the image, which here is what you want.

### UV Warnings

The UVs column of the surface table checks each surface:

| Shown | Meaning |
|---|---|
| Fills the image | The UVs span the whole square. |
| Covers part of the image | The UVs cover less than 90% of the square across or down, so only part of the pattern shows. |
| Outside 0–1 | The UVs reach outside the square, where the pattern's edge pixels are stretched. |
| No UVs | The surface has no UVs, so no pattern can be put on it. It stays as authored. |

The check is of the UVs' extent only. It cannot tell an upright layout from a sideways or mirrored one, so look at the model on the 3D tab: the screen name should read the right way up, from the front.

## How a Pattern Is Drawn

- It is the screen's native test pattern, drawn with the options set on the Patterns tab, including the logo if it is ticked there.
- It replaces the surface's material completely. It is drawn unlit, the way an LED face reads, whatever the material's color, emission or textures.
- Tiles removed from an LED wall are see-through, so a model that keeps the full rectangle still shows the wall's real shape.
- It is drawn at up to 2048 pixels on the long side on the 3D tab, and up to 1024 on spec sheets and in their HTML exports. Each pattern adds roughly 100–300 KB to an HTML export.

## Exporting from Blender

Use **glTF Binary (`.glb`)** with these settings:

- **Include:** the objects you want. Hidden helper objects can be left out with **Visible Objects**.
- **Data > Mesh:** keep **UVs** on.
- **Data > Material:** **Export**, so material names are kept.
- **Compression:** off.

See [3D Tab and Set Model](/docs/outputs/set-model/) for what else a model can contain.
