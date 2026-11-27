# ScreensPro

## Keep the docs' pictures up to date

The user docs (`website/src/content/docs/docs/`) show screenshots of the app and diagrams drawn to the demo show's numbers. When a change alters what the app looks like (a tab's layout, a button or field label, a panel) or changes the demo show, in the same change:

1. Fix any shot in `build/docsShots.mjs` that no longer reaches its state, and add a shot for any new feature a doc page describes.
2. Run `npm run docs:screenshots` (or name only the affected shots) and look at the PNGs that changed.
3. Redraw `website/src/assets/diagrams/*.svg` if the demo show's screens, rasters or deliveries changed.
4. Update the doc text and the images' alt text to match.

Details are in `website/README.md` under "Screenshots and diagrams".
