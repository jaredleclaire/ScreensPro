# ScreensPro

A local-first tool for screen producing teams: keep track of screen sizes and resolutions, and build the content templates that feed them.

It runs entirely in the browser. There is no server and no account; a project is a JSON file you save and share.

## Status

| Area | State |
|---|---|
| Screens: grid and gallery, filter, group, edit | Working |
| Design density and scale math | Working |
| Per-screen scale modes, set on the screen | Working |
| Design raster editor: drag, snap, align, per-raster scaling overrides | Working |
| Design raster layout from the set's front view (set model or screen positions), with the front view drawn behind | Working |
| Delivery packing, per-delivery screen selection, pixel map (CSV) | Working (automatic packing only) |
| ST maps: 32-bit float EXR, both directions | Working |
| After Effects script: design, screen and delivery comps | Working (script checked against a stand-in for After Effects, not yet run in After Effects itself) |
| Pattern generator: native, design and delivery PNGs, mattes, ZIP | Working |
| Spec sheets: show, screens, design rasters, delivery rasters, format and delivery sections, print to PDF | Working |
| Spec sheet revisions: issue Rev A, Rev B ..., with the change list drafted from what was edited | Working |
| 3D tab: imported set model (.glb), or screens placed by position | Working |
| Screen test patterns on set model surfaces, matched by material or object name or set by hand | Working |
| 3D view on spec sheets, including the patterns on the model | Working |
| Spec sheet export as one self-contained HTML file | Working |

## Run

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

`npm run build` writes a static site to `dist/` that can be served from any static host or sub-path.

## Website

The site for screenspro.app (home page, scrolling workflow explainer and documentation) lives in `website/`. See `website/README.md`.

```bash
npm run site:dev
```

`npm run site:build` builds the app and the site into `website/dist/`, with the app at `/app/`.

## Concepts

- **Screen**: an LED wall (tile spec × tile count), projection surface or monitor, with a native resolution and a physical size.
- **Scale mode**: how a screen's design resolution is derived. It is set per screen, in the screen inspector on the Screens tab; a screen that sets nothing uses density mode at the project's default density. A design raster can replace a screen's scaling for that raster only.
  - *native*: the hardware resolution, untouched.
  - *density*: physical size × a target pixel density (for example 4 px/in), so every screen takes up the right share of the raster whatever its real pitch.
  - *manual*: explicit pixels, optionally locked to the native aspect ratio.
  - *factor*: native resolution × a multiplier.
- **Design raster**: screens at their design resolution, laid out for content production.
- **Delivery**: a design raster packed as tightly as possible, each screen at its scaled or native size. A delivery covers every screen in its design raster, or only the ones ticked in its screen list; type and tag buttons select several at once.
- **Spec sheet**: a printable content specification covering one or more deliveries. It is an ordered list of sections: text sections you write (show details, video format, delivery method, notes) and generated ones. The generated sections are the screens in use (as a table, as a gallery of cards showing each screen's test pattern at a common physical scale, or both), a 3D view, the design rasters (each one behind the chosen deliveries, once, in full) and the delivery rasters (each delivery's diagram and pixel map). Screens are numbered per design raster, and delivery diagrams and pixel maps reuse those numbers.

## Logo

A project can carry one logo, uploaded from the Specs or Patterns tab. A PNG with a transparent background works best; larger images are scaled down to 800 pixels on the long side and stored inside the project file. The logo is shown in the header of every spec sheet and, when ticked on the Patterns tab, drawn on each screen's test pattern above its name. A light logo gets a dark panel behind it on spec sheets so it does not vanish on white paper; this is chosen automatically on upload and can be switched off.

## Revisions

A spec sheet keeps its own revision history. Issue a revision (Rev A, Rev B, ...) from the Revisions panel of the sheet editor when you send the sheet out. From then on the editor lists everything that has changed since: edited text rows, screens resized or renamed, screens added to or removed from a raster or delivery, and positions and sizes in the design and delivery rasters. Issuing the next revision records that list as its changes, which you can then edit, one change per line.

The sheet's Revisions section prints every revision with its date and changes, newest first, and the current revision and its issue date appear in the sheet header, in the title of an HTML export and in the export's file name. Printed pages also carry them in a footer with the page number, in browsers that support page margin boxes (Chrome and Edge 131 or later). While there are changes that have not been issued, all three read as a draft of the next revision ("Rev C draft") and the changes are listed at the top of the Revisions section. The section is left out until the first revision is issued.

Changes are found by comparing what the sheet states now with what it stated when the last revision was issued, so they cover the screens, rasters and deliveries the sheet documents as well as its own text. When one change moves three or more other screens in a raster, those moves are reported as a single line. The 3D set model is not compared.

## Sharing a spec sheet

A spec sheet can be printed (or saved as PDF) or exported as HTML. The HTML export is a single file with its styles, the 3D viewer and the scene all inline: it loads nothing from the network, so it opens offline, needs no hosting, and can equally be dropped on any static host if a link is wanted. It is typically a few tens of kilobytes. In print and PDF the 3D view is a still image of the default camera.

### Set model

The 3D tab holds the project's set model, and spec sheet 3D views show it. Import a `.glb` there. The model belongs to the project, is embedded in the project file and in every HTML export, and autosaves to IndexedDB because it is too large for localStorage. **Replace** swaps in a new export and keeps the surfaces set by hand.

Surfaces are shown as exported, with their own materials and textures, so screens textured in the authoring tool look as they were made. A surface (one object's use of one material) can instead show a screen's native test pattern, drawn with the Patterns tab's options and kept up to date as the screen changes:

- *By name*: a surface whose material name, or failing that object name, matches a screen's name. Case, punctuation, Blender's `.001` suffixes and an `SCR_` or `Screen` prefix are ignored. Matching can be switched off.
- *By hand*: any surface can be set to a screen, or to as authored, in the 3D tab's surface table. Choices are kept by object and material name.

A pattern fills the surface's UV square, upright as seen in Blender's UV editor, and replaces its material, drawn unlit. Removed LED tiles are see-through. Surfaces without UVs stay as authored, and the surface table flags UVs that leave the square or cover only part of it. Patterns are drawn at up to 2048 px on the 3D tab and 1024 px on spec sheets and in HTML exports, roughly 100–300 KB each. The naming and UV rules are written up in the docs page "Preparing a Set Model".

Exporting from Blender: use glTF Binary (`.glb`), leave Draco compression off, and keep textures as PNG or JPEG. Blender's Z-up scene is converted on export, so nothing needs rotating. Both Principled BSDF base color and Emission shaders (the usual choice for LED surfaces) carry across, with their image textures. Not supported: Draco or meshopt compression, Basis/KTX2 textures, texture mapping nodes (bake the mapping into the UVs), animation, lights and cameras. Textures count toward file size, so apply patterns at a reduced resolution, or let the app draw them by matching names. Keep UVs and materials in the export.

Without a model, the 3D tab and spec sheet views fall back to screens that have a position, set in the screen inspector and drawn as labeled rectangles over a 1 m floor grid. Positions are measured to the center of a screen's bottom edge: X to the audience's right, Y up, Z toward the audience.

The viewer and its `.glb` reader are `src/viewer/viewer.js`, plain WebGL 2 with no dependencies, because the export inlines that source file as-is. Name matching is `src/core/surfaces.ts`.

## ST maps

A delivery can export two ST maps as ZIP-compressed 32-bit float EXR:

- **Design → delivery**, at delivery size: apply it to a design render to produce the delivery.
- **Delivery → design**, at design size: apply it to a delivery to unpack it into the design layout.

Red is U, green is V, and alpha is 1 inside screens and 0 in the gaps. The defaults follow Nuke's STMap node: V = 0 at the bottom, and 0 to 1 spanning the image edges so pixel centers sit at (x + 0.5) / width. Both can be changed for tools that expect otherwise. To check a tool's convention, apply the design → delivery map to the design pattern PNG and compare with the delivery pattern PNG.

The writer was verified against OpenImageIO, which reads these files and reproduces the mapping exactly with:

```bash
oiiotool design.exr stmap.exr --st_warp:filter=box:flip_t=1 -o delivery.exr
```

## After Effects

A delivery can export an ExtendScript file (`.jsx`) that builds its comps. Run it with File → Scripts → Run Script File. It needs no plugins and no other files: every mapping is a plain layer transform.

- **1 Design**: one comp per design raster, at the raster's size. Author content here.
- **2 Screens**: one comp per screen, at the size of its region, with the design comp nested and shifted so the region fills the comp.
- **3 Delivery**: one comp per delivery, with the screen comps placed as packed. Screens packed at native resolution are scaled, and screens the packer turned are rotated 90° clockwise, matching the ST maps. Render this comp.

Frame rate and duration are set at export. The export covers the current delivery, or every delivery in the project. After Effects comps must be between 4 and 30000 px on each side; the export says which comp is out of range instead of writing a script that would fail.

The comp layout itself (`src/core/comps.ts`) is not specific to After Effects, so exporters for other compositing tools can reuse it.

## Layout

```
src/core/    Data model and math. No UI or browser dependencies; unit tested.
src/state/   Project store: undo/redo and browser autosave.
src/views/   Screens grid, gallery and inspector.
src/viewer/  Stand-alone 3D viewer, shared by the app and the HTML export.
src/ui/      Shared input components.
```

Physical dimensions are stored in millimeters. The project file schema is defined in `src/core/types.ts`.

## Fonts

Pattern text is set in [JetBrains Mono](https://www.jetbrains.com/lp/mono/), bundled with the app so patterns render identically on every machine. JetBrains Mono is licensed under the SIL Open Font License 1.1; its license text ships in the build's `THIRD-PARTY-NOTICES.txt`.

## License

ScreensPro is open source under the [MIT License](LICENSE).

ScreensPro plans content, not hardware. It is not a technical planning tool: do not use the screens you build in it for technical or structural planning, such as rigging, weight, loads, power or data. Get those figures from the screen manufacturer or supplier and from qualified engineers.

Minifying strips the license comments from bundled packages, so the app and website builds each write a `THIRD-PARTY-NOTICES.txt` next to their output, with the name, version and full license text of every package that ends up in it (`build/thirdPartyNotices.mjs`). The docs page "License and Privacy" links to both and covers data handling and the trademarks the docs mention.
