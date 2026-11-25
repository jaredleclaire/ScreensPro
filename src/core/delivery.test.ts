import { describe, expect, it } from 'vitest';
import { layoutDelivery, newDelivery, pixelMapCsv } from './delivery';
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
  p.groups = [{ id: 'g', name: 'Stage', screenIds: [], rule: { kinds: [], tags: ['stage'] } }];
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

  it('restricts to a group and reports group members missing from the raster', () => {
    const p = fixture();
    p.screens.push(screen('d', 100, 100, ['stage']));
    const l = layoutDelivery(p, { ...newDelivery('Stage', p.designRasters[0].id), groupId: 'g' })!;
    expect(l.regions.map((r) => r.id)).toEqual(['a', 'b']);
    expect(l.missing.map((s) => s.id)).toEqual(['d']);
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
      { ...newDelivery('Keep', id), groupId: 'g', padding: 8, align: 2, allowRotation: true, defaultSource: 'native', overrides: { a: { source: 'scaled', lockRotation: true } } },
    ];
    expect(parseProject(serializeProject(p))).toEqual(p);

    p.deliveries.push({ ...newDelivery('Orphan', 'gone') }, { ...newDelivery('Bad group', id), groupId: 'gone', overrides: { ghost: { source: 'native' } } });
    const loaded = parseProject(serializeProject(p));
    expect(loaded.deliveries.map((d) => d.name)).toEqual(['Keep', 'Bad group']);
    expect(loaded.deliveries[1].groupId).toBeNull();
    expect(loaded.deliveries[1].overrides).toEqual({});
  });
});
