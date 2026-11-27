import { describe, expect, it } from 'vitest';
import { layoutDelivery, newDelivery } from './delivery';
import { addScreens, newDesignRaster } from './design';
import { parseProject, serializeProject } from './project';
import { demoScreens } from './testProject';
import { blockPrints, designSections, keepDeliveries, linkify, moveItem, newSpecSheet, screensInUse, specFacts, textBlock } from './spec';

function project() {
  const p = demoScreens();
  p.designRasters.push(addScreens(newDesignRaster('Main', p.settings), p.screens, p.screens.map((s) => s.id), 0));
  p.deliveries.push(newDelivery('Full', p.designRasters[0].id));
  return p;
}

describe('spec sheets', () => {
  it('starts with the usual sections, their rows empty', () => {
    const s = newSpecSheet('Sheet', ['d']);
    expect(s.blocks.map((b) => b.title)).toEqual(['Show', 'Screens', '3D View', 'Design Rasters', 'Delivery Rasters', 'Video Format', 'Delivery', 'Notes', 'Revisions']);
    const rows = s.blocks.flatMap((b) => (b.kind === 'text' ? b.fields : []));
    expect(rows.map((f) => f.label)).toContain('Codec');
    expect(rows.every((f) => f.value === '')).toBe(true);
  });

  it('prints a text section only once it says something', () => {
    expect(blockPrints(textBlock('Notes'))).toBe(false);
    expect(blockPrints(textBlock('Show', ['Venue']))).toBe(false);
    expect(blockPrints(textBlock('Notes', [], 'Loops must be seamless.'))).toBe(true);
    expect(blockPrints({ ...textBlock('Show'), fields: [{ label: 'Venue', value: 'Arena' }] })).toBe(true);
    expect(blockPrints({ id: 'x', kind: 'screens', title: 'Screens' })).toBe(true);
  });

  it('lists each screen once across templates, with the templates that use it', () => {
    const p = project();
    const stage = { ...newDelivery('Stage', p.designRasters[0].id), screenIds: p.screens.filter((s) => s.tags.includes('stage')).map((s) => s.id) };
    const full = layoutDelivery(p, p.deliveries[0])!;
    const some = layoutDelivery(p, stage)!;
    expect(some.regions.length).toBeLessThan(full.regions.length);
    const rows = screensInUse([{ name: 'Full', layout: full }, { name: 'Stage', layout: some }]);
    expect(rows.map((r) => r.screen.id)).toEqual(full.regions.map((r) => r.screen.id));
    expect(rows.filter((r) => r.usedIn.join() === 'Full,Stage')).toHaveLength(some.regions.length);
    expect(rows.filter((r) => r.usedIn.join() === 'Full')).toHaveLength(full.regions.length - some.regions.length);
  });

  it('documents each design raster once, numbering screens for its deliveries to reuse', () => {
    const p = project();
    const stage = { ...newDelivery('Stage', p.designRasters[0].id), screenIds: p.screens.filter((s) => s.tags.includes('stage')).map((s) => s.id) };
    const other = newDesignRaster('Unused', p.settings);
    p.designRasters.push(other);
    const [main, ...rest] = designSections(p, [
      { delivery: p.deliveries[0], layout: layoutDelivery(p, p.deliveries[0]) },
      { delivery: stage, layout: layoutDelivery(p, stage) },
    ]);
    expect(rest).toEqual([]);
    expect(main.placed).toHaveLength(6);
    expect([...main.numbers.values()]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(main.usedIn.get(p.screens[0].id)).toEqual(['Full', 'Stage']);
    expect(main.usedIn.get(p.screens[5].id)).toEqual(['Full']);
  });

  it('removes deleted deliveries from sheets and drops sheets left empty', () => {
    const both = newSpecSheet('Both', ['a', 'b']);
    const one = newSpecSheet('One', ['a']);
    const untouched = newSpecSheet('Other', ['b']);
    const out = keepDeliveries([both, one, untouched], (id) => id !== 'a');
    expect(out.map((s) => s.title)).toEqual(['Both', 'Other']);
    expect(out[0].deliveryIds).toEqual(['b']);
    expect(out[1]).toBe(untouched);
  });

  it('states facts from the delivery', () => {
    const p = project();
    const d = p.deliveries[0];
    const facts = specFacts(layoutDelivery(p, d)!, d);
    expect(facts[1]).toEqual({ label: 'Delivery Raster', value: '2520 × 1486 px · 1.70:1 · 3.74 MP' });
    expect(facts[0].value).toBe('Main · 6646 × 944 px');
    expect(facts.map((f) => f.label)).toEqual(['Design Raster', 'Delivery Raster', 'Screens']);
  });

  it('mentions rotation, native packing and padding only when they apply', () => {
    const p = project();
    const d = { ...p.deliveries[0], allowRotation: true, padding: 8, overrides: { [p.screens[5].id]: { source: 'native' as const } } };
    const facts = specFacts(layoutDelivery(p, d)!, d);
    const labels = facts.map((f) => f.label);
    expect(labels).toContain('Padding');
    expect(facts.find((f) => f.label === 'Native Resolution')!.value).toBe('1 of 6 screens are packed at native resolution');
    if (labels.includes('Rotation')) expect(facts.find((f) => f.label === 'Rotation')!.value).toMatch(/turned 90° clockwise/);
  });

  it('reorders fields', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
  });

  it('survives a save and reload, and drops sheets whose deliveries are gone', () => {
    const p = project();
    const sheet = newSpecSheet('Content spec', [p.deliveries[0].id]);
    const format = sheet.blocks.find((b) => b.title === 'Video Format')!;
    if (format.kind === 'text') format.fields[0].value = 'HAP Q';
    sheet.show.deliveryDiagram = false;
    p.specSheets.push(sheet, newSpecSheet('Orphan', ['gone']), newSpecSheet('Partial', [p.deliveries[0].id, 'gone']));
    const loaded = parseProject(serializeProject(p));
    expect(loaded.specSheets[0]).toEqual(sheet);
    expect(loaded.specSheets.map((s) => s.title)).toEqual(['Content spec', 'Partial']);
    expect(loaded.specSheets[1].deliveryIds).toEqual([p.deliveries[0].id]);
    // Projects saved before spec sheets existed still load.
    const old = JSON.parse(serializeProject(p));
    delete old.specSheets;
    expect(parseProject(JSON.stringify(old)).specSheets).toEqual([]);
  });

  it('converts sheets saved before sections existed', () => {
    const p = project();
    const raw = JSON.parse(serializeProject(p));
    raw.specSheets = [
      { id: 's', title: 'Old', deliveryId: p.deliveries[0].id, fields: [{ label: 'Codec', value: 'HAP' }], notes: 'Loop.', show: { deliveryDiagram: true, designDiagram: false, screenList: true, pixelMap: true } },
    ];
    const [sheet] = parseProject(JSON.stringify(raw)).specSheets;
    expect(sheet.deliveryIds).toEqual([p.deliveries[0].id]);
    // The design diagram was switched off, so no Design Rasters section is added.
    expect(sheet.blocks.map((b) => b.kind)).toEqual(['text', 'screens', 'templates', 'revisions']);
    expect(sheet.blocks[0]).toMatchObject({ title: 'Details', fields: [{ label: 'Codec', value: 'HAP' }], body: 'Loop.' });
    expect(sheet.show).toEqual({ deliveryDiagram: true, pixelMap: true });
    raw.specSheets[0].show.designDiagram = true;
    expect(parseProject(JSON.stringify(raw)).specSheets[0].blocks.map((b) => b.kind)).toEqual(['text', 'screens', 'designs', 'templates', 'revisions']);
  });

  it('finds web addresses in text', () => {
    expect(linkify('HAP Q')).toEqual([{ text: 'HAP Q' }]);
    expect(linkify('https://portal.example.com/upload?job=12')).toEqual([{ text: 'https://portal.example.com/upload?job=12', href: 'https://portal.example.com/upload?job=12' }]);
    // Sentence punctuation and a bracket opened outside the address stay out of the link.
    expect(linkify('Upload at www.example.com/drop, then email us (see http://a.co/x_(1)).')).toEqual([
      { text: 'Upload at ' },
      { text: 'www.example.com/drop', href: 'https://www.example.com/drop' },
      { text: ', then email us (see ' },
      { text: 'http://a.co/x_(1)', href: 'http://a.co/x_(1)' },
      { text: ').' },
    ]);
    // Email addresses link to mailto; one inside a web address is part of that address.
    expect(linkify('Ask Sam (sam.lee+show@example.co.uk).')).toEqual([{ text: 'Ask Sam (' }, { text: 'sam.lee+show@example.co.uk', href: 'mailto:sam.lee+show@example.co.uk' }, { text: ').' }]);
    expect(linkify('https://user@host.example/a')).toEqual([{ text: 'https://user@host.example/a', href: 'https://user@host.example/a' }]);
    expect(linkify('@handle or 2 @ 59.94')).toEqual([{ text: '@handle or 2 @ 59.94' }]);
    // Other schemes, and a scheme with nothing after it, are left as text.
    expect(linkify('javascript:alert(1) ftp://x.y https:// www.')).toEqual([{ text: 'javascript:alert(1) ftp://x.y https:// www.' }]);
  });
});
