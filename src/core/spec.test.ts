import { describe, expect, it } from 'vitest';
import { layoutDelivery, newDelivery } from './delivery';
import { addScreens, newDesignRaster } from './design';
import { demoProject, parseProject, serializeProject } from './project';
import { moveItem, newSpecSheet, specFacts } from './spec';

function project() {
  const p = demoProject();
  p.designRasters.push(addScreens(newDesignRaster('Main', p.settings), p.screens, p.screens.map((s) => s.id), 0));
  p.deliveries.push(newDelivery('Full', p.designRasters[0].id));
  return p;
}

describe('spec sheets', () => {
  it('starts with the usual fields, empty', () => {
    const s = newSpecSheet('Sheet', 'd');
    expect(s.fields.map((f) => f.label)).toContain('Frame rate');
    expect(s.fields.every((f) => f.value === '')).toBe(true);
  });

  it('states facts from the delivery', () => {
    const p = project();
    const d = p.deliveries[0];
    const facts = specFacts(layoutDelivery(p, d)!, d, p.designRasters[0]);
    expect(facts[0]).toEqual({ label: 'Delivery raster', value: '2520 × 1486 px · 1.70:1 · 3.74 MP' });
    expect(facts[1].value).toBe('6906 × 944 px · 6.52 MP · 4 px/in');
    expect(facts.map((f) => f.label)).toEqual(['Delivery raster', 'Design raster', 'Screens']);
  });

  it('mentions rotation, native packing and padding only when they apply', () => {
    const p = project();
    const d = { ...p.deliveries[0], allowRotation: true, padding: 8, overrides: { [p.screens[6].id]: { source: 'native' as const } } };
    const facts = specFacts(layoutDelivery(p, d)!, d, p.designRasters[0]);
    const labels = facts.map((f) => f.label);
    expect(labels).toContain('Padding');
    expect(facts.find((f) => f.label === 'Native resolution')!.value).toBe('1 of 7 screens are packed at native resolution');
    if (labels.includes('Rotation')) expect(facts.find((f) => f.label === 'Rotation')!.value).toMatch(/turned 90° clockwise/);
  });

  it('reorders fields', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
  });

  it('survives a save and reload, and drops sheets whose delivery is gone', () => {
    const p = project();
    const sheet = { ...newSpecSheet('Content spec', p.deliveries[0].id), notes: 'Line one\nLine two' };
    sheet.fields[0].value = '59.94 fps';
    sheet.show.designDiagram = false;
    p.specSheets.push(sheet, newSpecSheet('Orphan', 'gone'));
    const loaded = parseProject(serializeProject(p));
    expect(loaded.specSheets).toEqual([sheet]);
    // Projects saved before spec sheets existed still load.
    const old = JSON.parse(serializeProject(p));
    delete old.specSheets;
    expect(parseProject(JSON.stringify(old)).specSheets).toEqual([]);
  });
});
