import { describe, expect, it } from 'vitest';
import { afterEffectsIssues, afterEffectsScript } from './afterEffects';
import { buildCompLayout, type CompLayout } from './comps';
import { layoutDelivery, newDelivery } from './delivery';
import { addScreens, newDesignRaster } from './design';
import { emptyProject } from './project';
import { mapPoint } from './stmap';
import type { Delivery, FixedScreen, Project } from './types';

const screen = (id: string, name: string, mmW: number, mmH: number): FixedScreen => ({
  id, name, tags: [], color: '#fff', notes: '', kind: 'projection', pxW: 1920, pxH: 1080, mmW, mmH,
});

/**
 * Design raster at 10 px/cm: LED Wall 300x150 at (0, 0), IMAG 100x200 at (300, 20).
 * IMAG's native resolution is 1920x1080.
 */
function fixture(): { project: Project; delivery: Delivery } {
  const p = emptyProject('Show');
  p.settings = { ...p.settings, density: 10, unit: 'cm', roundToEven: false };
  p.screens = [screen('led', 'LED Wall', 300, 150), screen('imag', 'IMAG', 100, 200)];
  const raster = addScreens(newDesignRaster('Design', p.settings), p.screens, ['led', 'imag'], 0);
  raster.entries[1].y = 20;
  p.designRasters = [raster];
  const delivery = newDelivery('Delivery', raster.id);
  p.deliveries = [delivery];
  return { project: p, delivery };
}

const comp = (layout: CompLayout, key: string) => layout.comps.find((c) => c.key === key)!;

describe('comp layout', () => {
  it('lists comps so every layer source comes first', () => {
    const { project, delivery } = fixture();
    const layout = buildCompLayout(project, [delivery]);
    const seen = new Set<string>();
    for (const c of layout.comps) {
      for (const l of c.layers) expect(seen.has(l.source)).toBe(true);
      seen.add(c.key);
    }
    expect(layout.comps.map((c) => c.group)).toEqual(['design', 'screen', 'screen', 'delivery']);
    expect(layout).toMatchObject({ name: 'Show', frameRate: 30, duration: 10 });
  });

  it('sizes the design comp to the raster and pins each screen comp to its region', () => {
    const { project, delivery } = fixture();
    const rasterId = project.designRasters[0].id;
    const layout = buildCompLayout(project, [delivery]);
    expect(comp(layout, `design:${rasterId}`)).toMatchObject({ name: 'Design', width: 400, height: 220, layers: [] });
    expect(comp(layout, `screen:${rasterId}:imag`)).toEqual({
      key: `screen:${rasterId}:imag`,
      group: 'screen',
      name: 'IMAG',
      width: 100,
      height: 200,
      layers: [{ source: `design:${rasterId}`, anchor: [300, 20], position: [0, 0], scale: [100, 100], rotation: 0 }],
    });
  });

  it('places screen comps in the delivery, scaling the ones packed at native resolution', () => {
    const { project, delivery } = fixture();
    const d: Delivery = { ...delivery, overrides: { imag: { source: 'native' } } };
    const packed = layoutDelivery(project, d)!;
    const layout = buildCompLayout(project, [d]);
    const out = comp(layout, `delivery:${d.id}`);
    expect([out.width, out.height]).toEqual([packed.size.width, packed.size.height]);
    for (const region of packed.regions) {
      const layer = out.layers.find((l) => l.source.endsWith(`:${region.id}`))!;
      expect(layer.position).toEqual([region.dst.x, region.dst.y]);
      expect(layer.scale).toEqual(region.id === 'imag' ? [1920, 540] : [100, 100]);
    }
  });

  it('turns rotated regions the same way the ST map does', () => {
    const { project, delivery } = fixture();
    // A tall screen and a wide strip: the packer turns one to sit beside the other.
    project.screens.push(screen('strip', 'Strip', 200, 20));
    project.designRasters[0] = addScreens(project.designRasters[0], project.screens, ['strip'], 0);
    const d: Delivery = { ...delivery, allowRotation: true, screenIds: ['imag', 'strip'] };
    const packed = layoutDelivery(project, d)!;
    const rotated = packed.regions.filter((r) => r.rotated);
    expect(rotated.length).toBeGreaterThan(0);

    const out = comp(buildCompLayout(project, [d]), `delivery:${d.id}`);
    for (const region of packed.regions) {
      const layer = out.layers.find((l) => l.source.endsWith(`:${region.id}`))!;
      expect(layer.rotation).toBe(region.rotated ? 90 : 0);
      // Apply the layer transform to points of the screen comp and compare with the ST map.
      for (const [sx, sy] of [[0, 0], [region.src.width, 0], [0, region.src.height], [7, 3]]) {
        const x = (sx * layer.scale[0]) / 100;
        const y = (sy * layer.scale[1]) / 100;
        const got = region.rotated ? { x: layer.position[0] - y, y: layer.position[1] + x } : { x: layer.position[0] + x, y: layer.position[1] + y };
        const want = mapPoint(region, 'deliveryToDesign', region.src.x + sx, region.src.y + sy);
        expect(got.x).toBeCloseTo(want.x);
        expect(got.y).toBeCloseTo(want.y);
      }
    }
  });

  it('keeps screen comps per design raster when deliveries use different rasters', () => {
    const { project, delivery } = fixture();
    const alt = addScreens({ ...newDesignRaster('Alt', project.settings), density: 5 }, project.screens, ['led'], 0);
    project.designRasters.push(alt);
    const second = newDelivery('Alt delivery', alt.id);
    const layout = buildCompLayout(project, [delivery, second]);
    expect(layout.comps.map((c) => c.group)).toEqual(['design', 'design', 'screen', 'screen', 'screen', 'delivery', 'delivery']);
    expect(comp(layout, `screen:${alt.id}:led`)).toMatchObject({ name: 'LED Wall (Alt)', width: 150, height: 75 });
    expect(comp(layout, `delivery:${second.id}`).layers.map((l) => l.source)).toEqual([`screen:${alt.id}:led`]);
  });

  it('skips deliveries whose design raster is gone and refuses to build nothing', () => {
    const { project, delivery } = fixture();
    const orphan = newDelivery('Orphan', 'gone');
    expect(buildCompLayout(project, [delivery, orphan]).comps.filter((c) => c.group === 'delivery')).toHaveLength(1);
    expect(() => buildCompLayout(project, [orphan])).toThrow();
    expect(() => buildCompLayout(project, [])).toThrow();
  });
});

describe('After Effects script', () => {
  it('rejects comps outside the size limits', () => {
    const { project, delivery } = fixture();
    project.designRasters[0].size = { width: 30002, height: 220 };
    const layout = buildCompLayout(project, [delivery]);
    expect(afterEffectsIssues(layout)).toHaveLength(1);
    expect(() => afterEffectsScript(layout)).toThrow(/Design/);
  });

  it('writes names as plain ASCII and survives replacement patterns in them', () => {
    const { project, delivery } = fixture();
    project.screens[0].name = 'Écran $& "A"';
    const script = afterEffectsScript(buildCompLayout(project, [delivery]));
    expect(/^[\x00-\x7e]*$/.test(script)).toBe(true);
    expect(script).toContain('\\u00c9cran $& \\"A\\"');
  });

  it('runs against a stand-in for the After Effects object model', () => {
    const { project, delivery } = fixture();
    const d: Delivery = { ...delivery, overrides: { imag: { source: 'native' } } };
    const packed = layoutDelivery(project, d)!;
    const script = afterEffectsScript(buildCompLayout(project, [d], { name: 'Tour', frameRate: 59.94, duration: 30 }));

    interface Item {
      type: string;
      name: string;
      parentFolder: Item | null;
      width?: number;
      height?: number;
      frameRate?: number;
      duration?: number;
      layerList?: { source: string; props: Record<string, { value?: unknown }> }[];
    }
    const items: Item[] = [];
    const undo: string[] = [];
    const app = {
      project: {
        items: {
          addFolder(name: string) {
            const f: Item = { type: 'folder', name, parentFolder: null };
            items.push(f);
            return f;
          },
          addComp(name: string, width: number, height: number, _par: number, duration: number, frameRate: number) {
            const c: Item = { type: 'comp', name, width, height, duration, frameRate, parentFolder: null, layerList: [] };
            Object.assign(c, {
              layers: {
                add(src: Item | undefined) {
                  if (!src) throw new Error(`missing source in ${name}`);
                  const props: Record<string, { value?: unknown; setValue(v: unknown): void }> = {};
                  const layer = {
                    source: src.name,
                    props,
                    property: (n: string) => (props[n] ??= { setValue(v: unknown) { this.value = v; } }),
                  };
                  c.layerList!.push(layer);
                  return layer;
                },
              },
            });
            items.push(c);
            return c;
          },
        },
      },
      beginUndoGroup: (n: string) => undo.push(`begin ${n}`),
      endUndoGroup: () => undo.push('end'),
    };
    new Function('app', script)(app);

    const byName = new Map(items.map((i) => [i.name, i]));
    expect(undo).toEqual(['begin ScreensPro: build Tour', 'end']);
    expect(byName.get('Tour')!.type).toBe('folder');
    expect(byName.get('1 Design')!.parentFolder!.name).toBe('Tour');
    expect(byName.get('Design')).toMatchObject({ width: 400, height: 220, frameRate: 59.94, duration: 30, parentFolder: { name: '1 Design' } });
    const imag = byName.get('IMAG')!;
    expect(imag.parentFolder!.name).toBe('2 Screens');
    expect(imag.layerList).toHaveLength(1);
    expect(imag.layerList![0]).toMatchObject({ source: 'Design', props: { 'Anchor Point': { value: [300, 20] }, Position: { value: [0, 0] }, Scale: { value: [100, 100] } } });
    expect(imag.layerList![0].props.Rotation).toBeUndefined();

    const out = byName.get('Delivery')!;
    expect(out.parentFolder!.name).toBe('3 Delivery');
    const region = packed.regions.find((r) => r.id === 'imag')!;
    expect(out.layerList!.find((l) => l.source === 'IMAG')).toMatchObject({
      props: { 'Anchor Point': { value: [0, 0] }, Position: { value: [region.dst.x, region.dst.y] }, Scale: { value: [1920, 540] } },
    });
  });
});
