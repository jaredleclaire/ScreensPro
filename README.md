# ScreensPro

A local-first tool for screen producing teams: keep track of screen sizes and resolutions, and build the content templates that feed them.

It runs entirely in the browser. There is no server and no account; a project is a JSON file you save and share.

## Status

| Area | State |
|---|---|
| Screens: grid and gallery, filter, group, edit | Working |
| Design density and scale math | Working |
| Design raster editor: drag, snap, align, per-screen scaling | Working |
| Delivery packing, groups, pixel map (CSV) | Working (automatic packing only) |
| ST maps (EXR) | Not built |
| Pattern generator: native, design and delivery PNGs, mattes, ZIP | Working |
| Delivery specification sheets | Not built |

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

## Concepts

- **Screen**: an LED wall (tile spec × tile count), projection surface or monitor, with a native resolution and a physical size.
- **Scale mode**: how a screen's design resolution is derived.
  - *native*: the hardware resolution, untouched.
  - *density*: physical size × a target pixel density (for example 4 px/in), so every screen takes up the right share of the raster whatever its real pitch.
  - *manual*: explicit pixels, optionally locked to the native aspect ratio.
  - *factor*: native resolution × a multiplier.
- **Group**: a virtual set of screens, picked by hand or by rule (type and tags).
- **Design raster**: screens at their design resolution, laid out for content production.
- **Delivery**: a design raster restricted to a group and packed as tightly as possible, each screen at its scaled or native size.

## Layout

```
src/core/    Data model and math. No UI or browser dependencies; unit tested.
src/state/   Project store: undo/redo and browser autosave.
src/views/   Screens grid, gallery and inspector.
src/ui/      Shared input components.
```

Physical dimensions are stored in millimetres. The project file schema is defined in `src/core/types.ts`.
