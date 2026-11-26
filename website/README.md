# ScreensPro website

The site for [screenspro.app](https://screenspro.app): a home page with the scrolling workflow explainer, and the documentation.

Built with [Astro](https://astro.build) and [Starlight](https://starlight.astro.build). The output is plain static files.

## Run

From the repository root:

```bash
npm run site:install
```

```bash
npm run site:dev
```

```bash
npm run site:build
```

`site:build` builds the app and the site and puts the app inside the site at `/app/`, so `website/dist/` is the whole of screenspro.app in one folder.

## Where things are

```
src/pages/index.astro       Home page: hero, workflow explainer, glossary.
src/explainer/explainer.ts  The explainer's stage. Runs the app's own scale and packing code.
src/explainer/view3d.ts     The explainer's 3D step. Mounts the app's own viewer.
src/styles/home.css         Home page styles.
src/styles/docs.css         Docs theme (colors, fonts) on top of Starlight.
src/content/docs/docs/      Documentation pages, in Markdown. Served under /docs/.
astro.config.mjs            Site settings and the docs sidebar.
src/site.ts                 Where the app is served (/app/).
```

## The 3D view

The explainer's 3D step mounts the app's own viewer (`../src/viewer/viewer.js`) over the stage. It shows the demo set model, `../demo/demo-stage.glb` (the same file the app's demo project opens with), with each screen's native test pattern put on the surface named after it. The camera frames the screens rather than the whole venue floor. If the model cannot be loaded, the screens stand at their placed positions instead.

To change the model, edit `../demo/demo-stage.blend` in Blender and export over `demo-stage.glb`, keeping the `SCR_<screen name>` object names. Then update the counts in `../src/state/demoModel.ts`; `demoModel.test.ts` checks them and that every demo screen still lands on a surface.

## Editing the docs

Each page is a Markdown file with a title and description at the top. To add a page, create the file under `src/content/docs/docs/` and add it to the `sidebar` list in `astro.config.mjs`.

## The explainer and the app

The explainer imports from `../src/core` (the `@core` alias). The sizes, the design raster and the packed delivery it shows are computed by the same code the app runs, on the app's demo show. If the core API changes, the site build will say so.
