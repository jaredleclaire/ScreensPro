import { describe, expect, it } from 'vitest';
import {
  addScreens, alignRects, applyPositions, arrangeRow, contentBounds, coverage, isTrimmed, newDesignRaster,
  outOfBoundsIds, overlappingIds, placeEntries, rasterSize, removeScreens, snapMove, trimToContent,
} from './design';
import { parseProject, serializeProject } from './project';
import { demoScreens } from './testProject';
import { nativeRes } from './screen';
import type { FixedScreen, ScaleContext } from './types';

const ctx: ScaleContext = { density: 10, unit: 'cm', roundToEven: false };
const screen = (id: string, mmW: number, mmH: number): FixedScreen => ({
  id, name: id, tags: [], color: '#fff', notes: '', kind: 'projection', pxW: 1920, pxH: 1080, mmW, mmH,
});
// At 10 px/cm: a = 300x150, b = 100x200
const screens = [screen('a', 300, 150), screen('b', 100, 200)];
const box = (id: string, x: number, y: number, width: number, height: number) => ({ id, x, y, width, height });

describe('design raster', () => {
  it('adds screens in a row with a gap and resolves their sizes', () => {
    const r = addScreens(newDesignRaster('D', ctx), screens, ['a', 'b'], 10);
    expect(placeEntries(r, screens).map(({ id, x, y, width, height }) => ({ id, x, y, width, height }))).toEqual([
      box('a', 0, 0, 300, 150),
      box('b', 310, 0, 100, 200),
    ]);
    expect(rasterSize(r, placeEntries(r, screens))).toEqual({ width: 410, height: 200 });
  });
  it('does not add a screen twice, and skips unknown ids', () => {
    const r = addScreens(addScreens(newDesignRaster('D', ctx), screens, ['a'], 0), screens, ['a', 'nope', 'b'], 0);
    expect(r.entries.map((e) => [e.screenId, e.x])).toEqual([['a', 0], ['b', 300]]);
  });
  it('follows the raster density and per-entry overrides', () => {
    let r = addScreens(newDesignRaster('D', ctx), screens, ['a', 'b'], 0);
    r = { ...r, density: 20, entries: r.entries.map((e) => (e.screenId === 'b' ? { ...e, scale: { mode: 'native' as const } } : e)) };
    const [a, b] = placeEntries(r, screens);
    expect([a.width, a.height]).toEqual([600, 300]);
    expect([b.width, b.height]).toEqual([1920, 1080]);
  });
  it('skips entries whose screen was deleted', () => {
    const r = addScreens(newDesignRaster('D', ctx), screens, ['a', 'b'], 0);
    expect(placeEntries(r, [screens[1]]).map((p) => p.id)).toEqual(['b']);
  });
  it('uses a fixed size when set', () => {
    const r = { ...addScreens(newDesignRaster('D', ctx), screens, ['a'], 0), size: { width: 1920, height: 1080 } };
    expect(rasterSize(r, placeEntries(r, screens))).toEqual({ width: 1920, height: 1080 });
    expect(rasterSize(newDesignRaster('E', ctx), [])).toEqual({ width: 1, height: 1 });
  });
  it("sizes each screen by its own scaling, which an entry can replace", () => {
    const own = screens.map((s) => (s.id === 'a' ? { ...s, scale: { mode: 'native' as const } } : s));
    const r = addScreens(newDesignRaster('D', ctx), own, ['a', 'b'], 0);
    const [a, b] = placeEntries(r, own);
    const [a0, b0] = placeEntries(addScreens(newDesignRaster('D', ctx), screens, ['a', 'b'], 0), screens);
    expect({ width: a.width, height: a.height }).toEqual(nativeRes(own[0]));
    expect(b.x).toBe(a.width);
    expect({ width: b.width, height: b.height }).toEqual({ width: b0.width, height: b0.height });
    const replaced = { ...r, entries: r.entries.map((e) => (e.screenId === 'a' ? { ...e, scale: { mode: 'density' as const } } : e)) };
    expect(placeEntries(replaced, own)[0].width).toBe(a0.width);
  });
  it('removes screens', () => {
    const r = addScreens(newDesignRaster('D', ctx), screens, ['a', 'b'], 0);
    expect(removeScreens(r, ['a']).entries.map((e) => e.screenId)).toEqual(['b']);
  });
  it('survives a save and reload', () => {
    const p = demoScreens();
    let r = addScreens(newDesignRaster('D', p.settings), p.screens, p.screens.map((s) => s.id), 8);
    r = { ...r, size: { width: 8000, height: 1000 }, entries: r.entries.map((e, i) => (i === 0 ? { ...e, scale: { mode: 'factor' as const, factor: 0.5 } } : e)) };
    p.designRasters.push(r);
    expect(parseProject(serializeProject(p))).toEqual(p);
  });
  it('drops entries pointing at missing screens when loading', () => {
    const p = demoScreens();
    p.designRasters.push({ ...newDesignRaster('D', p.settings), entries: [{ screenId: 'ghost', x: 0, y: 0 }, { screenId: p.screens[0].id, x: 5, y: 6 }] });
    expect(parseProject(serializeProject(p)).designRasters[0].entries).toEqual([{ screenId: p.screens[0].id, x: 5, y: 6 }]);
  });
});

describe('geometry', () => {
  const a = box('a', 0, 0, 100, 50);
  const b = box('b', 100, 0, 50, 50); // touches a, no overlap
  const c = box('c', 90, 40, 20, 20); // overlaps a and b

  it('measures content from the origin', () => {
    expect(contentBounds([a, c])).toEqual({ width: 110, height: 60 });
    expect(contentBounds([])).toEqual({ width: 0, height: 0 });
  });
  it('finds overlaps but not shared edges', () => {
    expect(overlappingIds([a, b])).toEqual(new Set());
    expect(overlappingIds([a, b, c])).toEqual(new Set(['a', 'b', 'c']));
  });
  it('finds rectangles outside the raster', () => {
    expect(outOfBoundsIds([a, b, box('n', -1, 0, 5, 5)], { width: 120, height: 50 })).toEqual(new Set(['b', 'n']));
  });
  it('arranges a row', () => {
    expect([...arrangeRow([b, a], 4)]).toEqual([['b', { x: 0, y: 0 }], ['a', { x: 54, y: 0 }]]);
  });
  it('aligns to the shared bounding box', () => {
    const tall = box('t', 0, 0, 10, 100);
    const short = box('s', 50, 20, 30, 40);
    expect(alignRects([tall, short], 'bottom').get('s')).toEqual({ x: 50, y: 60 });
    expect(alignRects([tall, short], 'vcenter').get('s')).toEqual({ x: 50, y: 30 });
    expect(alignRects([tall, short], 'right').get('t')).toEqual({ x: 70, y: 0 });
    expect(alignRects([tall, short], 'left').get('s')).toEqual({ x: 0, y: 20 });
  });
  it('applies positions to entries', () => {
    const r = applyPositions({ ...newDesignRaster('D', ctx), entries: [{ screenId: 'a', x: 0, y: 0 }, { screenId: 'b', x: 1, y: 1 }] }, new Map([['b', { x: 9, y: 8 }]]));
    expect(r.entries).toEqual([{ screenId: 'a', x: 0, y: 0 }, { screenId: 'b', x: 9, y: 8 }]);
  });
  it('snaps a dragged edge to a nearby edge', () => {
    // moving b's left edge (100) by 207 lands at 307; other's right edge is 300 -> snap back 7
    const other = box('o', 200, 0, 100, 50);
    const s = snapMove([b], [other], 207, 3, 8);
    expect(s).toEqual({ dx: 200, dy: 0, guideX: 300, guideY: 0 });
  });
  it('leaves the offset alone beyond the threshold, and snaps to extra lines', () => {
    expect(snapMove([b], [box('o', 400, 300, 10, 10)], 20, 20, 8)).toEqual({ dx: 20, dy: 20, guideX: null, guideY: null });
    expect(snapMove([b], [], -95, 0, 8, { width: 500, height: 500 }).dx).toBe(-100);
  });
  it('snaps centers to centers, and to the raster center lines', () => {
    // b is 50 wide at x=100 (center 125); other's center is 400
    const other = box('o', 300, 300, 200, 40);
    expect(snapMove([b], [other], 271, 0, 8)).toEqual({ dx: 275, dy: 0, guideX: 400, guideY: null });
    // b center y is 25; raster center line is 250
    expect(snapMove([b], [], 0, 230, 8, { width: 1000, height: 500 })).toMatchObject({ dy: 225, guideY: 250 });
  });
  it('prefers the closest of an edge match and a center match', () => {
    // moving left edge 100+196=296 is 4 from other's left (300); center 321 is 79 from 400 -> edge wins
    expect(snapMove([b], [box('o', 300, 300, 200, 40)], 196, 0, 8).dx).toBe(200);
  });
  it('trims a raster to the outline of its screens', () => {
    const r = { ...newDesignRaster('D', ctx), size: { width: 2000, height: 2000 }, entries: [{ screenId: 'a', x: 40, y: 30 }, { screenId: 'b', x: 400, y: 10 }] };
    const placed = placeEntries(r, screens); // a 300x150, b 100x200
    expect(isTrimmed(r, placed)).toBe(false);
    const t = trimToContent(r, placed);
    expect(t.entries).toEqual([{ screenId: 'a', x: 0, y: 20 }, { screenId: 'b', x: 360, y: 0 }]);
    expect(t.size).toEqual({ width: 460, height: 200 });
    expect(isTrimmed(t, placeEntries(t, screens))).toBe(true);
    // An auto-sized raster stays auto; only the offset is removed.
    expect(trimToContent({ ...r, size: null }, placed).size).toBeNull();
  });
  it('computes coverage', () => {
    expect(coverage([a, b], { width: 150, height: 100 })).toBe(0.5);
  });
});
