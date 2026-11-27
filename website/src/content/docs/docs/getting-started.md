---
title: Getting Started
description: Open the app, look around the demo show and save a project.
---

ScreensPro needs nothing installed. [Open the app](/app/) in a current browser.

## The Demo Show

The first time you open the app it loads a small demo show: an upstage LED wall, a header, two portals and two IMAG projection screens, with a set model of the stage on the **3D** tab, two design rasters, two deliveries and a spec sheet already issued at Rev B. Use it to look around. **New** in the header starts an empty project and **Demo** opens a fresh copy of the demo show; either way, **Undo** brings the previous project back.

![The app on the Screens tab with the demo show open: six screens listed with their native resolution, physical size, pitch and design resolution.](../../../assets/screenshots/screens-grid.png)

## The Six Tabs

The tabs follow the order of the work.

| Tab | What you do there |
|---|---|
| **Screens** | Add and edit screens, as a grid or a gallery. Filter, group and tag them. Set each screen's scale mode in the inspector. |
| **Design** | Create design rasters and lay screens out in them: drag, snap and align. |
| **Delivery** | Pack a design raster into a delivery, choose which screens it covers, and export the pixel map, ST maps and After Effects script. |
| **Patterns** | Generate test patterns for screens, design rasters and deliveries, and download them as a ZIP. |
| **3D** | Import the set model, see each screen's test pattern on it, and choose which surface shows which screen. |
| **Specs** | Build spec sheets, issue revisions, print them or export HTML. |

## Project Settings

The bar under the header holds the project's defaults:

- **Default density**: the target pixel density for screens that do not set their own scaling. See [Scale Modes](/docs/concepts/scale-modes/).
- **Round to even pixels**: keeps design resolutions even, which many codecs and tools prefer.
- **Show sizes in**: the unit physical sizes are displayed in. Sizes are always stored in millimeters.

## Saving and Sharing

Your work autosaves in the browser, so closing the tab does not lose it. To keep a copy or send the project to someone, use **Save**: it downloads the project as a JSON file. **Open…** loads one.

The project file is self-contained. A logo and a 3D set model, if the project has them, are stored inside it. See [Project File](/docs/reference/project-file/).

## A First Pass, Start to Finish

1. On **Screens**, add your screens with **+ LED**, **+ Projection** and **+ Monitor**, and enter their sizes.
2. On **Design**, create a design raster and arrange the screens the way content should be authored.
3. On **Delivery**, create a delivery from that raster and check how it packs.
4. On **Patterns**, download the test patterns and try them on the real system.
5. On **Specs**, create a spec sheet for the delivery, fill in the show details and issue Rev A.
