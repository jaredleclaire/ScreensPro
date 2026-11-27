import { describe, expect, it } from 'vitest';
import { chooseScreens, layoutDelivery, newDelivery, packedPlacements, pixelMapCsv, placeByHand } from './delivery';
import { addScreens, newDesignRaster } from './design';
import { emptyProject, parseProject, serializeProject } from './project';
import type { FixedScreen, Project } from './types';

const screen = (id: string, mmW: number, mmH: number, tags: string[] = []): FixedScreen => ({
  id, name: id.toUpperCase(), tags, color: '#fff', notes: '', kind: 'projection', pxW: 1920, pxH: 1080, mmW, mmH,
});

/** Three screens in a design row at 10 px/cm: a 300x150, b 100x200, c 300x50. */
function fixture(): Project {
  const p = emptyProject('T');
  p.settings = { ...p.settings, density: 10, unit: 'cm', roundToEven: false };
  p.screens = [screen('a', 300, 150, ['stage']), screen('b', 100, 200, ['stage']), screen('c', 300, 50)];
  p.designRasters = [addScreens(newDesignRaster('Design', p.settings), p.screens, ['a', 'b', 'c'], 0)];
  return p;
}

describe('delivery', () => {
  it('packs every screen of the design raster at its design size', () => {
    const p = fixture();
    const l = layoutDelivery(p, newDelivery('All', p.designRasters[0].id))!;
    expect(l.regions.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    // a + c stack to 300x200, b sits beside them: a perfect 400x200
    expect(l.size.width * l.size.height).toBe(80000);
    expect(l.fill).toBe(1);
    const b = l.regions.find((r) => r.id === 'b')!;
    expect(b.src).toEqual({ x: 300, y: 0, width: 100, height: 200 });
    expect([b.dst.width, b.dst.height]).toEqual([100, 200]);
    expect(b.source).toBe('scaled');
  });

  it('restricts to its chosen screens and reports chosen screens missing from the raster', () => {
    const p = fixture();
    p.screens.push(screen('d', 100, 100, ['stage']));
    const l = layoutDelivery(p, { ...newDelivery('Stage', p.designRasters[0].id), screenIds: ['a', 'b', 'd'] })!;
    expect(l.regions.map((r) => r.id)).toEqual(['a', 'b']);
    expect(l.candidates.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(l.missing.map((s) => s.id)).toEqual(['d']);
    expect(layoutDelivery(p, { ...newDelivery('None', p.designRasters[0].id), screenIds: [] })!.regions).toEqual([]);
  });

  it('keeps a screen list until every screen is back in, then means "all screens" again', () => {
    const p = fixture();
    const l = layoutDelivery(p, newDelivery('All', p.designRasters[0].id))!;
    expect(chooseScreens(l, ['c', 'a'])).toEqual(['a', 'c']);
    expect(chooseScreens(l, ['a', 'b', 'c'])).toBeNull();
    expect(chooseScreens(l, ['a', 'ghost'])).toEqual(['a']);
    expect(chooseScreens(l, [])).toEqual([]);
  });

  it('includes screens added later only while the delivery means "all screens"', () => {
    const p = fixture();
    const id = p.designRasters[0].id;
    p.screens.push(screen('d', 100, 100));
    p.designRasters = [addScreens(p.designRasters[0], p.screens, ['d'], 0)];
    expect(layoutDelivery(p, newDelivery('All', id))!.regions.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(layoutDelivery(p, { ...newDelivery('Some', id), screenIds: ['a', 'b'] })!.regions.map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('packs at native resolution by default or per screen', () => {
    const p = fixture();
    const base = newDelivery('N', p.designRasters[0].id);
    const all = layoutDelivery(p, { ...base, defaultSource: 'native' })!;
    expect(all.regions.every((r) => r.dst.width === 1920 && r.dst.height === 1080)).toBe(true);
    const one = layoutDelivery(p, { ...base, overrides: { c: { source: 'native' } } })!;
    expect(one.regions.map((r) => [r.source, r.dst.width])).toEqual([['scaled', 300], ['scaled', 100], ['native', 1920]]);
    // The design rectangle is unchanged: only the delivery size differs.
    expect(one.regions[2].src).toEqual({ x: 400, y: 0, width: 300, height: 50 });
  });

  it('rotates only when allowed and not locked', () => {
    const p = fixture();
    p.screens = [screen('a', 400, 50), screen('b', 50, 400)];
    p.designRasters = [addScreens(newDesignRaster('D', p.settings), p.screens, ['a', 'b'], 0)];
    const base = newDelivery('R', p.designRasters[0].id);
    expect(layoutDelivery(p, base)!.regions.some((r) => r.rotated)).toBe(false);
    const rot = layoutDelivery(p, { ...base, allowRotation: true })!;
    expect(rot.size.width * rot.size.height).toBe(40000);
    const turned = rot.regions.find((r) => r.rotated)!;
    expect([turned.dst.width, turned.dst.height]).toEqual([turned.src.height, turned.src.width]);
    const locked = layoutDelivery(p, { ...base, allowRotation: true, overrides: { a: { lockRotation: true }, b: { lockRotation: true } } })!;
    expect(locked.regions.some((r) => r.rotated)).toBe(false);
  });

  it('applies padding', () => {
    const p = fixture();
    const l = layoutDelivery(p, { ...newDelivery('P', p.designRasters[0].id), padding: 10 })!;
    expect(l.fill).toBeLessThan(1);
    expect(l.size.width * l.size.height).toBeGreaterThan(80000);
  });

  it('returns null when the design raster is gone', () => {
    expect(layoutDelivery(fixture(), newDelivery('X', 'nope'))).toBeNull();
  });

  it('writes a pixel map', () => {
    const p = fixture();
    p.screens[0].name = 'Wall, "main"';
    const csv = pixelMapCsv(layoutDelivery(p, newDelivery('All', p.designRasters[0].id))!);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('screen,packed_at,design_x,design_y,design_w,design_h,delivery_x,delivery_y,delivery_w,delivery_h,rotated_90_cw');
    expect(lines[1].startsWith('"Wall, ""main""",scaled,0,0,300,150,')).toBe(true);
    expect(lines).toHaveLength(4);
  });

  it('survives a save and reload, dropping dangling references', () => {
    const p = fixture();
    const id = p.designRasters[0].id;
    p.deliveries = [
      { ...newDelivery('Keep', id), screenIds: ['a', 'b'], padding: 8, align: 2, allowRotation: true, defaultSource: 'native', overrides: { a: { source: 'scaled', lockRotation: true } } },
    ];
    expect(parseProject(serializeProject(p))).toEqual(p);

    p.deliveries.push({ ...newDelivery('Orphan', 'gone') }, { ...newDelivery('Stale', id), screenIds: ['a', 'ghost'], overrides: { ghost: { source: 'native' } } });
    const loaded = parseProject(serializeProject(p));
    expect(loaded.deliveries.map((d) => d.name)).toEqual(['Keep', 'Stale']);
    expect(loaded.deliveries[1].screenIds).toEqual(['a']);
    expect(loaded.deliveries[1].overrides).toEqual({});
  });

  it('places screens by hand, rotated about their top-left corner', () => {
    const p = fixture();
    const d = { ...newDelivery('M', p.designRasters[0].id), arrangement: 'manual' as const, manual: { size: null, placements: { a: { x: 0, y: 0 }, b: { x: 500, y: 10, rotated: true as const }, c: { x: 0, y: 300 } } } };
    const l = layoutDelivery(p, d)!;
    expect(l.arrangement).toBe('manual');
    expect(l.regions.map((r) => [r.id, r.dst, r.rotated])).toEqual([
      ['a', { x: 0, y: 0, width: 300, height: 150 }, false],
      ['b', { x: 500, y: 10, width: 200, height: 100 }, true],
      ['c', { x: 0, y: 300, width: 300, height: 50 }, false],
    ]);
    // Fits the screens from the origin, or keeps a fixed size.
    expect(l.size).toEqual({ width: 700, height: 350 });
    expect(layoutDelivery(p, { ...d, manual: { ...d.manual, size: { width: 3840, height: 2160 } } })!.size).toEqual({ width: 3840, height: 2160 });
    // Packing ignores the hand placement but keeps it.
    const packed = layoutDelivery(p, { ...d, arrangement: undefined })!;
    expect(packed.size.width * packed.size.height).toBe(80000);
  });

  it('packs screens that have no hand placement under the placed ones', () => {
    const p = fixture();
    const d = { ...newDelivery('M', p.designRasters[0].id), align: 8, arrangement: 'manual' as const, manual: { size: null, placements: { a: { x: 0, y: 0 } } } };
    const l = layoutDelivery(p, d)!;
    expect(l.unplaced).toEqual(['b', 'c']);
    for (const r of l.regions.filter((r) => r.id !== 'a')) expect(r.dst.y).toBeGreaterThanOrEqual(152);
  });

  it('starts hand placement from the packed layout, and restores it after packing in between', () => {
    const p = fixture();
    const d = newDelivery('M', p.designRasters[0].id);
    const first = placeByHand(p, d);
    expect(first.manual!.placements).toEqual(packedPlacements(p, d));
    expect(layoutDelivery(p, first)!.regions.map((r) => r.dst)).toEqual(layoutDelivery(p, d)!.regions.map((r) => r.dst));
    const moved = { ...first, arrangement: undefined, manual: { size: null, placements: { ...first.manual!.placements, a: { x: 999, y: 0 } } } };
    expect(placeByHand(p, moved).manual!.placements.a).toEqual({ x: 999, y: 0 });
  });

  it('saves and reloads a hand placement, dropping screens that are gone', () => {
    const p = fixture();
    const id = p.designRasters[0].id;
    p.deliveries = [{ ...newDelivery('M', id), arrangement: 'manual', manual: { size: { width: 1920, height: 1080 }, placements: { a: { x: 4, y: 8, rotated: true }, b: { x: 0, y: 0 } } } }];
    expect(parseProject(serializeProject(p))).toEqual(p);
    const raw = JSON.parse(serializeProject(p));
    raw.deliveries[0].manual.placements.ghost = { x: 1, y: 1 };
    raw.deliveries[0].manual.size = { width: 0, height: 5 };
    const loaded = parseProject(JSON.stringify(raw)).deliveries[0];
    expect(Object.keys(loaded.manual!.placements)).toEqual(['a', 'b']);
    expect(loaded.manual!.size).toBeNull();
    // A packed delivery saves no trace of hand placement.
    expect(Object.keys(JSON.parse(serializeProject({ ...p, deliveries: [newDelivery('P', id)] })).deliveries[0])).not.toContain('arrangement');
  });

  it('turns the shared groups of older projects into a screen list on each delivery', () => {
    const p = fixture();
    const id = p.designRasters[0].id;
    const raw = JSON.parse(serializeProject(p));
    raw.groups = [
      { id: 'rule', name: 'Stage', screenIds: [], rule: { kinds: [], tags: ['stage'] } },
      { id: 'hand', name: 'Picked', screenIds: ['c', 'ghost'], rule: null },
    ];
    const old = (name: string, groupId: string | null) => {
      const { screenIds: _, ...rest } = newDelivery(name, id);
      return { ...rest, groupId };
    };
    raw.deliveries = [old('All', null), old('Stage', 'rule'), old('Picked', 'hand'), old('Lost', 'gone')];
    const loaded = parseProject(JSON.stringify(raw));
    expect(loaded.deliveries.map((d) => d.screenIds)).toEqual([null, ['a', 'b'], ['c'], null]);
    expect('groups' in loaded).toBe(false);
  });
});
