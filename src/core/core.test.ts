import { describe, expect, it } from 'vitest';
import { duplicateScreen, emptyProject, parseProject, serializeProject, uniqueName } from './project';
import { demoScreens } from './testProject';
import { describeScale, designSize, resolveScale, roundToEven, scaleFactor } from './scale';
import { formatAspect, nativeRes, pitchMm, ppi, screenIssues, sizeFromDiagonal, sizeMm, removedRects, tileCount, totalPixels, withRemoved } from './screen';
import type { FixedScreen, LedScreen, ScaleContext } from './types';
import { convert } from './units';

const base = { tags: [] as string[], color: '#fff', notes: '' };
// 8 m x 2 m wall of 500 mm, 192 px tiles
const wall: LedScreen = { ...base, id: 'w', name: 'Wall', kind: 'led', tile: { name: 't', pxW: 192, pxH: 192, mmW: 500, mmH: 500 }, cols: 16, rows: 4 };
const hd: FixedScreen = { ...base, id: 'p', name: 'Proj', kind: 'projection', pxW: 1920, pxH: 1080, mmW: 3000, mmH: 1500 };
const ctx: ScaleContext = { density: 4, unit: 'in', roundToEven: true };

describe('units', () => {
  it('converts between units', () => {
    expect(convert(25.4, 'mm', 'in')).toBeCloseTo(1);
    expect(convert(8, 'm', 'ft')).toBeCloseTo(26.2467, 3);
    expect(convert(1, 'ft', 'in')).toBeCloseTo(12);
  });
});

describe('screen', () => {
  it('derives LED resolution and size from tiles', () => {
    expect(nativeRes(wall)).toEqual({ width: 3072, height: 768 });
    expect(sizeMm(wall)).toEqual({ width: 8000, height: 2000 });
  });
  it('computes density', () => {
    expect(pitchMm(wall)).toBeCloseTo(2.604, 3);
    expect(ppi(wall)).toBeCloseTo(9.754, 3);
  });
  it('formats aspect ratios', () => {
    expect(formatAspect({ width: 1920, height: 1080 })).toBe('16:9');
    expect(formatAspect({ width: 3072, height: 768 })).toBe('4:1');
    expect(formatAspect({ width: 1921, height: 1080 })).toBe('1.78:1');
  });
  it('derives panel size from a diagonal', () => {
    const s = sizeFromDiagonal(55 * 25.4, { width: 1920, height: 1080 });
    expect(s.width).toBeCloseTo(1217.6, 1);
    expect(s.height).toBeCloseTo(684.9, 1);
  });
  it('reports invalid screens', () => {
    expect(screenIssues(wall)).toEqual([]);
    expect(screenIssues({ ...wall, cols: 0 }).length).toBeGreaterThan(0);
    expect(screenIssues({ ...hd, mmW: 0 })).toContain('Physical size must be greater than zero');
  });
});

describe('scale', () => {
  it('rounds to even', () => {
    expect(roundToEven(1259.8)).toBe(1260);
    expect(roundToEven(315)).toBe(316);
    expect(roundToEven(314.4)).toBe(314);
  });
  it('native bypasses everything', () => {
    expect(resolveScale(wall, { mode: 'native' }, ctx)).toEqual({ width: 3072, height: 768 });
  });
  it('density uses physical size, inheriting the context by default', () => {
    // 8000 mm = 314.96 in -> 1259.8 px at 4 px/in; 2000 mm -> 314.96 px
    expect(resolveScale(wall, undefined, ctx)).toEqual({ width: 1260, height: 314 });
    expect(resolveScale(wall, { mode: 'density' }, { ...ctx, roundToEven: false })).toEqual({ width: 1260, height: 315 });
  });
  it('density accepts its own value and unit', () => {
    // 3 m x 1.5 m at 10 px/cm
    expect(resolveScale(hd, { mode: 'density', density: 10, unit: 'cm', roundToEven: false }, ctx)).toEqual({ width: 3000, height: 1500 });
  });
  it('density with preserveAspect follows the native aspect, not the physical one', () => {
    expect(resolveScale(hd, { mode: 'density', density: 10, unit: 'cm', roundToEven: false, preserveAspect: true }, ctx)).toEqual({ width: 3000, height: 1688 });
  });
  it('manual and factor', () => {
    expect(resolveScale(hd, { mode: 'manual', width: 1280, height: 999, preserveAspect: true }, ctx)).toEqual({ width: 1280, height: 720 });
    expect(resolveScale(hd, { mode: 'manual', width: 1281, height: 721, roundToEven: false }, ctx)).toEqual({ width: 1281, height: 721 });
    expect(resolveScale(hd, { mode: 'factor', factor: 0.5 }, ctx)).toEqual({ width: 960, height: 540 });
  });
  it('never returns a zero dimension', () => {
    expect(resolveScale(hd, { mode: 'factor', factor: 0.0001 }, ctx)).toEqual({ width: 2, height: 2 });
    expect(resolveScale(hd, { mode: 'factor', factor: 0.0001, roundToEven: false }, ctx)).toEqual({ width: 1, height: 1 });
  });
  it("uses the screen's own scaling unless overridden", () => {
    expect(designSize(wall, ctx)).toEqual({ width: 1260, height: 314 });
    const bypass: LedScreen = { ...wall, scale: { mode: 'native' } };
    expect(designSize(bypass, ctx)).toEqual({ width: 3072, height: 768 });
    expect(designSize(bypass, ctx, { mode: 'factor', factor: 0.5 })).toEqual({ width: 1536, height: 384 });
    // A screen in density mode with no density of its own follows whatever context it is resolved in.
    const locked: LedScreen = { ...wall, scale: { mode: 'density', preserveAspect: true } };
    expect(designSize(locked, { ...ctx, density: 8 })).toEqual({ width: 2520, height: 630 });
  });
  it('describes a spec', () => {
    expect(describeScale(undefined, ctx)).toBe('4 px/in');
    expect(describeScale({ mode: 'density', density: 10, unit: 'cm' }, ctx)).toBe('10 px/cm');
    expect(describeScale({ mode: 'native' }, ctx)).toBe('Native');
    expect(describeScale({ mode: 'manual', width: 1920, height: 1080 }, ctx)).toBe('1920 × 1080');
    expect(describeScale({ mode: 'factor', factor: 0.5 }, ctx)).toBe('× 0.5');
  });
  it('reports the scale factor', () => {
    expect(scaleFactor(wall, { width: 1536, height: 384 })).toBe(0.5);
  });
});

describe('project', () => {
  it('keeps the default 3D view, and drops one it cannot use', () => {
    const p = demoScreens();
    p.camera = { yaw: 1.2, pitch: 0.4, dist: 18.5, target: [0.5, 2, -1] };
    expect(parseProject(serializeProject(p))).toEqual(p);
    const raw = JSON.parse(serializeProject(p));
    raw.camera = { yaw: 1, pitch: 0.3, dist: 0, target: [0, 0, 0] };
    expect(parseProject(JSON.stringify(raw)).camera).toBeUndefined();
    raw.camera = { yaw: 1, pitch: 9, dist: 4, target: [0, 1, 0] };
    expect(parseProject(JSON.stringify(raw)).camera).toEqual({ yaw: 1, pitch: 1.55, dist: 4, target: [0, 1, 0] });
  });

  it('keeps the 3D background color, and drops one that is not #rrggbb', () => {
    const p = demoScreens();
    p.viewBackground = '#1A1D23';
    expect(parseProject(serializeProject(p))).toEqual(p);
    const raw = JSON.parse(serializeProject(p));
    raw.viewBackground = 'red';
    expect(parseProject(JSON.stringify(raw)).viewBackground).toBeUndefined();
  });

  it('round-trips through JSON', () => {
    const p = demoScreens();
    expect(parseProject(serializeProject(p))).toEqual(p);
  });
  it('keeps per-screen scaling through a save and reload', () => {
    const p = demoScreens();
    p.screens[0].scale = { mode: 'native' };
    p.screens[1].scale = { mode: 'density', density: 6, unit: 'in', preserveAspect: true };
    p.screens[2].scale = { mode: 'manual', width: 400, height: 2000, roundToEven: false };
    p.screens[3].scale = { mode: 'factor', factor: 0.5 };
    expect(parseProject(serializeProject(p))).toEqual(p);
  });
  it('drops scaling it cannot use when loading', () => {
    const p = demoScreens();
    const raw = JSON.parse(serializeProject(p));
    raw.screens[0].scale = { mode: 'manual', width: 1920 };
    raw.screens[1].scale = { mode: 'zoom' };
    raw.screens[2].scale = { mode: 'factor', factor: 0 };
    expect(parseProject(JSON.stringify(raw))).toEqual(p);
  });
  it('rejects files that are not projects', () => {
    expect(() => parseProject('nope')).toThrow('not valid JSON');
    expect(() => parseProject('{"schema":"other"}')).toThrow('not a ScreensPro project');
    const bad = { ...emptyProject(), screens: [{ kind: 'led', cols: 2, rows: 2 }] };
    expect(() => parseProject(JSON.stringify(bad))).toThrow('screens[0].tile is missing');
  });
  it('names duplicates uniquely', () => {
    expect(uniqueName('Wall', [wall])).toBe('Wall 2');
    const copy = duplicateScreen(wall, [wall, { ...wall, name: 'Wall 2' }]);
    expect(copy.name).toBe('Wall 3');
    expect(copy.id).not.toBe(wall.id);
  });
});

describe('removed tiles', () => {
  // The demo show's upstage wall with every tile in place: 24 × 10 tiles of 192 px.
  const wall = () => withRemoved(demoScreens().screens[0] as LedScreen, []);
  it('keeps only tiles inside the grid, once each, in reading order', () => {
    const s = withRemoved(wall(), [{ col: 5, row: 2 }, { col: 0, row: 0 }, { col: 5, row: 2 }, { col: 24, row: 0 }, { col: 1, row: -1 }]);
    expect(s.removed).toEqual([{ col: 0, row: 0 }, { col: 5, row: 2 }]);
    expect(tileCount(s)).toBe(238);
  });
  it('drops the field when nothing is removed', () => {
    expect('removed' in withRemoved(withRemoved(wall(), [{ col: 0, row: 0 }]), [])).toBe(false);
  });
  it('leaves resolution and size alone but counts fewer pixels', () => {
    const s = withRemoved(wall(), [{ col: 0, row: 0 }, { col: 1, row: 0 }]);
    expect(nativeRes(s)).toEqual(nativeRes(wall()));
    expect(totalPixels(s)).toBe(totalPixels(wall()) - 2 * 192 * 192);
  });
  it('forgets tiles outside a grid that was made smaller', () => {
    const s = withRemoved(wall(), [{ col: 23, row: 9 }, { col: 2, row: 1 }]);
    expect(withRemoved({ ...s, cols: 20 }, s.removed ?? []).removed).toEqual([{ col: 2, row: 1 }]);
  });
  it('flags a wall with every tile removed', () => {
    const s = withRemoved({ ...wall(), cols: 1, rows: 1 }, [{ col: 0, row: 0 }]);
    expect(screenIssues(s)).toContain('Every tile is removed');
  });
  it('survives saving and opening', () => {
    const p = demoScreens();
    p.screens[0] = withRemoved(wall(), [{ col: 3, row: 4 }]);
    expect((parseProject(serializeProject(p)).screens[0] as LedScreen).removed).toEqual([{ col: 3, row: 4 }]);
  });
});

describe('removed tiles in a drawing', () => {
  const s = withRemoved({ ...(demoScreens().screens[0] as LedScreen), cols: 4, rows: 2 }, [{ col: 0, row: 0 }, { col: 3, row: 1 }]);
  it('scales tiles into the rectangle the screen is drawn in', () => {
    expect(removedRects(s, { x: 10, y: 20, width: 400, height: 100 })).toEqual([
      { x: 10, y: 20, width: 100, height: 50 },
      { x: 310, y: 70, width: 100, height: 50 },
    ]);
  });
  it('turns them with a screen rotated 90 degrees clockwise', () => {
    // Drawn 100 wide by 400 tall: the screen's top-left tile lands top-right, its bottom-right tile bottom-left.
    expect(removedRects(s, { x: 0, y: 0, width: 100, height: 400 }, true)).toEqual([
      { x: 50, y: 0, width: 50, height: 100 },
      { x: 0, y: 300, width: 50, height: 100 },
    ]);
  });
});
