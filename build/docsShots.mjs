// The screenshots in the documentation, and how to take each one.
// build/docsScreenshots.mjs runs these against the app on the demo show and writes
// website/src/assets/screenshots/<name>.png.
//
// Each shot gets a fresh page on the demo show. `run` clicks to the state to capture;
// `clip` picks one element instead of the whole viewport (see screenshot() in docsScreenshots.mjs);
// `viewport` overrides the size for that shot.

const tab = (label) => async (p) => {
  await p.click(label, '.tabs');
  await p.settle(800);
};

// The section of the spec sheet preview whose heading starts with `title`.
const sheetSection = (title) => `js:${sheetSectionEl(title)}`;
const sheetSectionEl = (title) =>
  `[...document.querySelectorAll('.sheet section')].find((s) => s.querySelector('h2')?.textContent.trim().toLowerCase().startsWith(${JSON.stringify(title.toLowerCase())}))`;

// The pattern card on the Patterns tab whose title starts with `name`.
const patternCard = (name) =>
  `js:[...document.querySelectorAll('.pattern-card')].find((c) => c.querySelector('.pattern-title')?.textContent.trim().startsWith(${JSON.stringify(name)}))`;

export const SHOTS = [
  // Screens
  { name: 'screens-grid', run: tab('Screens') },
  {
    name: 'screens-inspector',
    run: async (p) => {
      await tab('Screens')(p);
      await p.click('Upstage wall', '.grid');
      await p.settle();
    },
  },
  {
    name: 'screens-gallery',
    run: async (p) => {
      await tab('Screens')(p);
      await p.click('Gallery', '.toolbar');
      await p.settle(1000);
    },
    viewport: { height: 600 },
  },

  // Design
  { name: 'design-raster', run: tab('Design') },
  {
    name: 'design-set-front-view',
    run: async (p) => {
      await tab('Design')(p);
      await p.click('Show set front view');
      await p.settle(1500);
    },
  },

  // Delivery
  { name: 'delivery', run: tab('Delivery') },
  { name: 'pixel-map-table', run: tab('Delivery'), clip: { target: '.pixel-map', padding: 0 } },
  { name: 'st-maps-panel', run: tab('Delivery'), clip: { target: 'legend:ST maps (EXR)', padding: 8 } },
  { name: 'after-effects-panel', run: tab('Delivery'), clip: { target: 'legend:After Effects', padding: 8 } },

  // Patterns
  { name: 'patterns', run: tab('Patterns') },
  { name: 'pattern-native', run: tab('Patterns'), clip: patternCard('Upstage wall') },
  { name: 'pattern-design', run: tab('Patterns'), clip: patternCard('Primary Design') },
  { name: 'pattern-delivery', run: tab('Patterns'), clip: patternCard('Primary Delivery') },

  // 3D
  { name: 'model', run: async (p) => { await tab('3D')(p); await p.settle(2000); } },
  { name: 'model-surfaces', run: tab('3D'), clip: { target: '.surfaces', padding: 0 }, viewport: { height: 1100 } },

  // Specs
  { name: 'spec', run: async (p) => { await tab('Specs')(p); await p.settle(2000); } },
  {
    name: 'spec-revisions',
    run: async (p) => {
      await tab('Specs')(p);
      // Open the latest revision, to show its change list.
      await p.evaluate(`document.querySelector('.side details.block-editor:has(.icon-btn[aria-label="Remove Rev B"])').open = true`);
    },
    clip: { target: 'legend:Revisions', padding: 8 },
    viewport: { height: 1100 },
  },
  { name: 'spec-revisions-printed', run: tab('Specs'), clip: { target: sheetSection('Revisions'), padding: 24 }, viewport: { height: 1100 } },
  { name: 'spec-screens', run: tab('Specs'), clip: { target: sheetSection('Screens'), padding: 24 }, viewport: { height: 1400 } },
  { name: 'spec-delivery', run: tab('Specs'), clip: { target: `js:${sheetSectionEl('Delivery Rasters')}?.querySelector('.sheet-template')`, padding: 24 }, viewport: { height: 1400 } },
];
