import { describe, expect, it } from 'vitest';
import { triangle } from '../viewer/glbFixture';
import { addScreens, newDesignRaster, placeEntries, trimToContent } from './design';
import { frontScreens, frontToRaster, guessFrontOrigin, layoutFromFront, type FrontScreen } from './frontView';
import { parseProject, serializeProject } from './project';
import { demoScreens } from './testProject';
import { encodeBase64 } from './scene';
import type { FixedScreen, ScaleContext, SetModel } from './types';

const ctx: ScaleContext = { density: 10, unit: 'cm', roundToEven: false }; // 1 px/mm
const screen = (id: string, mmW: number, mmH: number): FixedScreen => ({
  id, name: id, tags: [], color: '#fff', notes: '', kind: 'projection', pxW: 1920, pxH: 1080, mmW, mmH,
});
/** A screen's place in the front view, by the center of its bottom edge. */
const at = (s: FixedScreen, x: number, y: number): [string, FrontScreen] => {
  const [l, r, b, t] = [x - s.mmW / 2, x + s.mmW / 2, y, y + s.mmH];
  return [s.id, { outline: [[l, b], [r, b], [r, t], [l, t]], left: l, right: r, bottom: b, top: t }];
};
const close = (v: number[], want: number[]) => v.forEach((n, i) => expect(n).toBeCloseTo(want[i], 6));
const rasterWith = (screens: FixedScreen[]) => addScreens(newDesignRaster('D', ctx), screens, screens.map((s) => s.id), 0);

describe('Front view', () => {
  it('finds screens on the set model by the bounding box of their surfaces', () => {
    const p = demoScreens();
    const bytes = triangle({ nodes: [{ children: [1], translation: [10, 0, 0] }, { name: 'SCR_Upstage_Wall', mesh: 0, scale: [2, 2, 2] }] });
    const model: SetModel = { name: 'm.glb', data: encodeBase64(bytes), meshes: 1, triangles: 1, textures: 0 };
    const f = frontScreens(p.screens, model);
    const wall = f.get(p.screens[0].id)!;
    close([wall.left, wall.right, wall.bottom, wall.top], [10000, 12000, 0, 2000]);
    // No surface shows the rest.
    expect([...f.keys()]).toEqual([p.screens[0].id]);
    expect(frontScreens(p.screens, null).size).toBe(0);
  });
});

describe('Laying out from the front view', () => {
  const screens = [screen('wall', 4000, 2000), screen('left', 1000, 1000), screen('loose', 500, 300)];
  const right = screen('right', 1000, 1000);
  const front = new Map([at(screens[0], 0, 1000), at(screens[1], -3000, 0), at(right, 3000, 0)]);

  it('centers each screen where the set has it, from the raster origin, with the rest underneath', () => {
    const { raster, placed, unplaced } = layoutFromFront(rasterWith(screens), screens, front, 20);
    expect(placed).toEqual(['wall', 'left']);
    expect(unplaced).toEqual(['loose']);
    const at = Object.fromEntries(placeEntries(raster, screens).map((r) => [r.id, [r.x, r.y, r.width, r.height]]));
    // Wall spans x -2000..2000, y 1000..3000; left spans x -3500..-2500, y 0..1000. Top-left of the set is (-3500, 3000).
    expect(at.wall).toEqual([1500, 0, 4000, 2000]);
    expect(at.left).toEqual([0, 2000, 1000, 1000]);
    expect(at.loose).toEqual([0, 3020, 500, 300]);
    expect(raster.front).toEqual({ x: 3500, y: 3000 });
    expect(frontToRaster(raster, raster.front!, -3500, 3000)).toEqual({ x: 0, y: 0 });
  });

  it('follows the raster density and keeps centers for screens scaled their own way', () => {
    let r = { ...rasterWith(screens), density: 20 }; // 2 px/mm
    r = { ...r, entries: r.entries.map((e) => (e.screenId === 'left' ? { ...e, scale: { mode: 'manual' as const, width: 100, height: 100 } } : e)) };
    const out = placeEntries(layoutFromFront(r, screens, front, 0).raster, screens);
    const left = out.find((p) => p.id === 'left')!;
    const wall = out.find((p) => p.id === 'wall')!;
    // Centers 3000 mm apart across, 1500 mm apart down: 6000 and 3000 px.
    expect(wall.x + wall.width / 2 - (left.x + left.width / 2)).toBe(6000);
    expect(left.y + left.height / 2 - (wall.y + wall.height / 2)).toBe(3000);
  });

  it('leaves the raster alone when no screen is in the set', () => {
    const loose = [screen('a', 100, 100), screen('b', 100, 100)];
    const r = rasterWith(loose);
    expect(layoutFromFront(r, loose, front, 0)).toEqual({ raster: r, placed: [], unplaced: ['a', 'b'] });
  });

  it('keeps the front view in step when trimmed, and saves it with the project', () => {
    const { raster } = layoutFromFront(rasterWith(screens), screens, front, 0);
    const moved = { ...raster, front: { x: raster.front!.x + 50, y: raster.front!.y + 30 }, entries: raster.entries.map((e) => ({ ...e, x: e.x + 50, y: e.y + 30 })) };
    expect(trimToContent(moved, placeEntries(moved, screens)).front).toEqual(raster.front);

    const p = { ...demoScreens(), screens, designRasters: [raster] };
    expect(parseProject(serializeProject(p)).designRasters[0].front).toEqual(raster.front);
  });

  it('works out the front view from a layout that never recorded it', () => {
    const f = new Map([...front].filter(([id]) => id !== 'right'));
    const { raster } = layoutFromFront(rasterWith(screens), screens, f, 0);
    const { front: _, ...unrecorded } = raster;
    // One screen dragged away does not pull it off.
    const three = [...screens, right];
    const laid = layoutFromFront(rasterWith(three), three, front, 0).raster;
    const dragged = { ...laid, entries: laid.entries.map((e) => (e.screenId === 'left' ? { ...e, x: e.x + 777 } : e)) };
    expect(guessFrontOrigin(dragged, placeEntries(dragged, three), front)).toEqual(laid.front);
    expect(guessFrontOrigin(unrecorded, placeEntries(unrecorded, screens), f)).toEqual(raster.front);
    // With nothing laid out yet, the set's top-left goes at the raster origin.
    expect(guessFrontOrigin(unrecorded, [], f)).toEqual({ x: 3500, y: 3000 });
    expect(guessFrontOrigin(unrecorded, [], new Map())).toBeNull();
  });
});
