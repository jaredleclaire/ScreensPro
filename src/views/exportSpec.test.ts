import { describe, expect, it } from 'vitest';
import { newDelivery } from '../core/delivery';
import { addScreens, newDesignRaster } from '../core/design';
import { parseProject, serializeProject } from '../core/project';
import { demoScreens } from '../core/testProject';
import { encodeBase64 } from '../core/scene';
import { newSpecSheet } from '../core/spec';
import { triangle } from '../viewer/glbFixture';
import { readGlb } from '../viewer/viewer.js';
import { specHtml } from './exportSpec';
import { pageFooterCss } from './SpecDocument';

function project() {
  const p = demoScreens();
  p.designRasters.push(addScreens(newDesignRaster('Main', p.settings), p.screens, p.screens.map((s) => s.id), 0));
  p.deliveries.push(newDelivery('Full', p.designRasters[0].id));
  p.specSheets.push(newSpecSheet('Content <spec>', [p.deliveries[0].id]));
  return p;
}

function withModel(p: ReturnType<typeof project>) {
  const bytes = triangle();
  p.model = { name: 'set.glb', data: encodeBase64(bytes), ...readGlb(bytes).stats };
  return p;
}

/** The scene the export hands the viewer. */
const sceneIn = (html: string) => JSON.parse(/mountViewer\(document\.querySelector\('\[data-viewer\]'\), (.*)\);\n<\/script>/.exec(html)![1]);

describe('HTML spec export', () => {
  it('is one file that loads nothing from elsewhere', () => {
    const p = withModel(project());
    const html = specHtml(p, p.specSheets[0]);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<title>Content &lt;spec&gt; · Demo Show</title>');
    expect(html).toContain('Upstage wall');
    expect(html).not.toMatch(/<(script|link|img)[^>]+(src|href)=/);
    expect(html).not.toMatch(/url\(|@import/);
    expect(html.match(/<script/g)).toHaveLength(1);
  });

  it('carries the viewer and the set model scene', () => {
    const p = withModel(project());
    const html = specHtml(p, p.specSheets[0]);
    expect(html).toContain('data-viewer');
    expect(html).toContain('export function mountViewer');
    expect(sceneIn(html)).toEqual({ screens: [], model: p.model!.data });
    expect(html).not.toContain('1 m floor grid');
  });

  it('keeps names in the scene from closing the script element early', () => {
    const bytes = triangle({ nodes: [{ children: [1] }, { name: 'Wall </script><b>', mesh: 0 }] });
    const material = readGlb(bytes).prims[0].material.name;
    const p = project();
    p.model = { name: 'set.glb', data: encodeBase64(bytes), ...readGlb(bytes).stats, surfaces: [{ object: 'Wall </script><b>', material, screenId: p.screens[0].id }] };
    const html = specHtml(p, p.specSheets[0], {}, { [p.screens[0].id]: 'data:image/png;base64,AAAA' });
    expect(sceneIn(html).surfaces).toEqual([{ object: 'Wall </script><b>', material, image: 'data:image/png;base64,AAAA' }]);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it('opens at the default view when the project has one', () => {
    const p = withModel(project());
    p.camera = { yaw: 2, pitch: 0.5, dist: 30, target: [1, 2, 3] };
    expect(sceneIn(specHtml(p, p.specSheets[0])).camera).toEqual(p.camera);
  });

  it('uses the project\'s 3D background', () => {
    const p = withModel(project());
    p.viewBackground = '#1a1d23';
    expect(sceneIn(specHtml(p, p.specSheets[0])).background).toBe('#1a1d23');
  });

  it('leaves the viewer out when there is no set model', () => {
    const p = project();
    const html = specHtml(p, p.specSheets[0]);
    expect(html).not.toContain('data-viewer');
    expect(html).not.toContain('<script');
  });

  it('carries the issued revision in the header and the page title', async () => {
    const { issueRevision } = await import('../core/revisions');
    const p = project();
    expect(specHtml(p, p.specSheets[0])).not.toContain('sheet-rev');
    p.specSheets[0] = issueRevision(p, p.specSheets[0], '1 Jan 2027');
    let html = specHtml(p, p.specSheets[0]);
    expect(html).toContain('<title>Content &lt;spec&gt; · Rev A · Demo Show</title>');
    expect(html).toContain('<p class="sheet-rev"><strong>Rev A</strong> · Issued 1 Jan 2027</p>');
    p.specSheets[0].title = 'Changed';
    html = specHtml(p, p.specSheets[0]);
    expect(html).toContain('<title>Changed · Rev B draft · Demo Show</title>');
    expect(html).toContain('<strong>Rev B draft</strong> · 1 change since Rev A, not yet issued');
  });

  it('puts the document and its revision in a footer on every printed page', async () => {
    const { issueRevision } = await import('../core/revisions');
    const p = project();
    p.specSheets[0].title = 'Spec';
    expect(specHtml(p, p.specSheets[0])).toContain('@bottom-left { content: "Demo Show \\b7  Spec";');
    p.specSheets[0] = issueRevision(p, p.specSheets[0], '1 Jan 2027');
    const html = specHtml(p, p.specSheets[0]);
    expect(html).toContain('content: "Demo Show \\b7  Spec \\b7  Rev A \\b7  Issued 1 Jan 2027";');
    expect(html).toContain('counter(page) " of " counter(pages)');
    // Nothing in a title can close the string or the style element.
    const css = pageFooterCss('a"; } </style><b>\\ é');
    expect(css).toContain('content: "a\\22 \\3b  \\7d  \\3c \\2f style\\3e \\3c b\\3e \\5c  \\e9 ";');
    expect(css.match(/"/g)).toHaveLength(6);
  });

  it('can show the screens as a gallery, with pattern images carried inline', () => {
    const p = project();
    const screens = p.specSheets[0].blocks.find((b) => b.kind === 'screens')!;
    if (screens.kind !== 'screens') throw new Error('expected the screen list');
    expect(specHtml(p, p.specSheets[0])).not.toContain('screen-cards');
    screens.layout = 'gallery';
    const thumb = 'data:image/png;base64,AAAA';
    const html = specHtml(p, p.specSheets[0], { [p.screens[0].id]: thumb });
    expect(html.match(/<figure class="screen-card"/g)).toHaveLength(6);
    // The one screen with a thumbnail gets an image; the rest fall back to a block of color. Nothing is loaded from elsewhere.
    expect(html.match(/<img[^>]+src="([^"]+)"/g)).toHaveLength(1);
    expect(html).toContain(`<img src="${thumb}" alt="Test pattern for Upstage wall"`);
    expect(html).not.toContain('<th>Screen</th><th>Type</th>');
    screens.layout = 'both';
    const both = specHtml(p, p.specSheets[0]);
    expect(both).toContain('screen-cards');
    expect(both).toContain('<th>Screen</th><th>Type</th>');
    // The choice is saved with the project.
    expect(parseProject(serializeProject(p)).specSheets[0].blocks.find((b) => b.kind === 'screens')).toMatchObject({ layout: 'both' });
  });

  it('shows the project logo in the header, carried inline', () => {
    const p = project();
    expect(specHtml(p, p.specSheets[0])).not.toContain('sheet-logo');
    p.logo = { name: 'logo.png', data: 'data:image/png;base64,AAAA', width: 300, height: 100 };
    expect(specHtml(p, p.specSheets[0])).toContain('<img class="sheet-logo" src="data:image/png;base64,AAAA" alt=""/></header>');
    expect(parseProject(serializeProject(p)).logo).toEqual(p.logo);
    // Anything that is not an inline image is dropped on load.
    expect(parseProject(serializeProject({ ...p, logo: { ...p.logo, data: 'https://example.com/logo.png' } })).logo).toBeNull();
  });

  it('prints web addresses in text sections as links', () => {
    const p = project();
    const delivery = p.specSheets[0].blocks.find((b) => b.title === 'Delivery')!;
    if (delivery.kind !== 'text') throw new Error('expected a text section');
    delivery.fields.find((f) => f.label === 'Deliver To')!.value = 'https://portal.example.com/up?a=1&b=2';
    delivery.body = 'Help: www.example.com/help.';
    const html = specHtml(p, p.specSheets[0]);
    expect(html).toContain('<a href="https://portal.example.com/up?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">https://portal.example.com/up?a=1&amp;b=2</a>');
    expect(html).toContain('Help: <a href="https://www.example.com/help" target="_blank" rel="noopener noreferrer">www.example.com/help</a>.');
  });
});
