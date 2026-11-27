---
title: Spec Sheets
description: A printable content specification covering one or more deliveries.
---

A **spec sheet** is a printable content specification covering one or more deliveries. It is what you send to the people making and delivering content.

![The Specs tab: the sheet editor on the left, with the logo, deliveries covered and sections, and a live preview of the printed sheet on the right.](../../../../assets/screenshots/spec.png)

## Sections

A sheet is an ordered list of sections. Reorder, rename, add and remove them in the sheet editor on the **Specs** tab.

**Text sections** are the ones you write: labeled rows and a paragraph of prose. Typical ones are show details, video format, delivery method and notes. Web and email addresses in the text become links.

**Generated sections** are built from the project:

| Section | Contents |
|---|---|
| **Screens** | The screens in use: as a table of figures, as a gallery of cards showing each screen's test pattern at a common physical scale, or both. |
| **3D view** | The set model, with each screen's test pattern on it. Left out when the project has no set model. See [3D Tab and Set Model](/docs/outputs/set-model/). |
| **Design rasters** | Each design raster behind the chosen deliveries, once, in full. |
| **Delivery rasters** | Each delivery's diagram and pixel map. |
| **Revisions** | The sheet's issued revisions and what changed in each. See [Revisions](/docs/concepts/revisions/). |

Screens are numbered per design raster, and delivery diagrams and pixel maps reuse those numbers.

![The Screens section of a spec sheet, shown both ways: cards with each screen's test pattern at a common physical scale, and a table of figures.](../../../../assets/screenshots/spec-screens.png)

## Logo

A project can carry one logo, uploaded from the Specs or Patterns tab. It is shown in the header of every spec sheet and, when ticked on the Patterns tab, on each screen's test pattern.

A PNG with a transparent background works best. Larger images are scaled down to 800 pixels on the long side and stored inside the project file. A light logo gets a dark panel behind it on spec sheets so it does not vanish on white paper; this is chosen automatically on upload and can be switched off.

## Sending It Out

Print the sheet (or save it as PDF), or export it as one self-contained HTML file. See [Sharing a Spec Sheet](/docs/outputs/sharing/).
