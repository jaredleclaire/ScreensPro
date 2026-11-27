---
title: After Effects Script
description: An ExtendScript file that builds design, screen and delivery comps.
---

A delivery can export an ExtendScript file (`.jsx`) that builds its comps in After Effects. Run it with **File → Scripts → Run Script File**. It needs no plugins and no other files: every mapping is a plain layer transform.

:::caution
The script has been checked against a stand-in for After Effects. It has not yet been run in After Effects itself.
:::

## The Comps

| Folder | Comps | Use |
|---|---|---|
| **1 Design** | One per design raster, at the raster's size. | Author content here. |
| **2 Screens** | One per screen, at the size of its region, with the design comp nested and shifted so the region fills the comp. | Intermediate. |
| **3 Delivery** | One per delivery, with the screen comps placed as packed. | Render this comp. |

Screens packed at native resolution are scaled, and screens the packer turned are rotated 90° clockwise, matching the [ST maps](/docs/outputs/st-maps/).

## Options

Frame rate and duration are set at export. The export covers the current delivery, or every delivery in the project.

![The After Effects panel on the Delivery tab.](../../../../assets/screenshots/after-effects-panel.png)

## Limits

After Effects comps must be between 4 and 30000 px on each side. The export says which comp is out of range instead of writing a script that would fail.
