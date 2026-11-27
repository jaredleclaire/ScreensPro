import { describe, expect, it } from 'vitest';
import { triangle } from '../viewer/glbFixture';
import { readGlb } from '../viewer/viewer.js';
import { parseProject, serializeProject } from './project';
import { demoScreens } from './testProject';
import { encodeBase64 } from './scene';
import { assignSurface, matchKey, modelSurfaces, projectSurfaces, resolveSurfaces, screensOnModel, viewerSurfaces, type Surface } from './surfaces';
import type { SetModel } from './types';

const surface = (object: string, material: string, uv: Surface['uv'] = 'fill'): Surface => ({ object, material, triangles: 2, uv });

describe('Surface names', () => {
  it('ignores case, separators, Blender suffixes and a screen prefix', () => {
    const wall = matchKey('Upstage wall');
    for (const name of ['Upstage_Wall', 'upstage-wall', 'UPSTAGE WALL.001', 'SCR_Upstage_Wall', 'Screen: Upstage Wall', 'scr.upstage.wall']) expect(matchKey(name)).toBe(wall);
    // Only a prefix set off from the rest counts.
    expect(matchKey('Scrim')).toBe('scrim');
    expect(matchKey('Screen 1')).toBe(matchKey('SCR_1'));
    expect(matchKey('Écran')).toBe('écran');
  });
});

describe('Resolving surfaces', () => {
  const p = demoScreens();
  const [wall, left] = p.screens;
  const none: Pick<SetModel, 'matchNames' | 'surfaces'> = {};

  it('matches by material name first, then by object name', () => {
    const r = resolveSurfaces([surface('Cube.003', wall.name), surface(left.name, 'LED'), surface(left.name, wall.name), surface('Truss', 'Steel')], p.screens, none);
    expect(r.map((s) => [s.screenId, s.source])).toEqual([
      [wall.id, 'material'],
      [left.id, 'object'],
      [wall.id, 'material'],
      [null, 'none'],
    ]);
  });

  it('keeps surfaces set by hand, until their screen is deleted', () => {
    const surfaces = [surface('Cube', wall.name), surface('Truss', 'Steel')];
    const set = assignSurface(assignSurface(undefined, 'Cube', wall.name, null), 'Truss', 'Steel', left.id);
    expect(resolveSurfaces(surfaces, p.screens, { surfaces: set }).map((s) => [s.screenId, s.source])).toEqual([
      [null, 'authored'],
      [left.id, 'manual'],
    ]);
    // Deleting the screen hands the surface back to matching.
    expect(resolveSurfaces(surfaces, p.screens.slice(2), { surfaces: set })[1].source).toBe('none');
    // Handing it back by hand removes the entry.
    expect(assignSurface(set, 'Cube', wall.name, undefined)).toEqual([{ object: 'Truss', material: 'Steel', screenId: left.id }]);
  });

  it('matches nothing by name when matching is off', () => {
    expect(resolveSurfaces([surface('Cube', wall.name)], p.screens, { matchNames: false })[0].screenId).toBeNull();
  });

  it('puts patterns only on surfaces with UVs and an image', () => {
    const r = resolveSurfaces([surface('A', wall.name), surface('B', left.name, 'none'), surface('C', 'Steel')], p.screens, none);
    expect(screensOnModel(r, p.screens)).toEqual([wall]);
    expect(viewerSurfaces(r, { [wall.id]: 'data:wall', [left.id]: 'data:left' })).toEqual([{ object: 'A', material: wall.name, image: 'data:wall' }]);
    expect(viewerSurfaces(r, {})).toEqual([]);
  });
});

describe('Model surfaces', () => {
  it('lists each object and material pair with its UV fit', () => {
    const named = triangle({ nodes: [{ children: [1], translation: [10, 0, 0] }, { name: 'Upstage wall', mesh: 0, scale: [2, 2, 2] }], materials: [{ name: 'LED' }] });
    expect(modelSurfaces(readGlb(named))).toEqual([{ object: 'Upstage wall', material: 'LED', triangles: 1, uv: 'fill' }]);
    // Unnamed objects and materials get names from their place in the file.
    expect(modelSurfaces(readGlb(triangle()))).toEqual([{ object: 'Object 2', material: 'Material 1', triangles: 1, uv: 'fill' }]);
  });

  it('flags UVs that leave the image or cover only part of it', () => {
    const glb = readGlb(triangle());
    const uvs = glb.prims[0].uvs!;
    uvs.set([0, 0, 0.5, 0, 0, 0.5]);
    expect(modelSurfaces(glb)[0].uv).toBe('partial');
    uvs.set([0, 0, 2, 0, 0, 1]);
    expect(modelSurfaces(glb)[0].uv).toBe('outside');
    glb.prims[0].uvs = null;
    expect(modelSurfaces(glb)[0].uv).toBe('none');
  });

  it('reads the project model and keeps assignments through a save', () => {
    const p = demoScreens();
    const bytes = triangle({ nodes: [{ children: [1] }, { name: 'SCR_Upstage_Wall', mesh: 0 }] });
    p.model = { name: 'set.glb', data: encodeBase64(bytes), ...readGlb(bytes).stats };
    expect(projectSurfaces(p.model, p.screens).map((s) => s.screenId)).toEqual([p.screens[0].id]);

    p.model = { ...p.model, matchNames: false, surfaces: [{ object: 'SCR_Upstage_Wall', material: 'Material 1', screenId: p.screens[1].id }] };
    const loaded = parseProject(serializeProject(p));
    expect(loaded.model).toEqual(p.model);
    expect(projectSurfaces(loaded.model, loaded.screens).map((s) => [s.screenId, s.source])).toEqual([[p.screens[1].id, 'manual']]);
    // A model still loading from the browser's storage has no surfaces yet.
    expect(projectSurfaces({ ...p.model, data: '' }, p.screens)).toEqual([]);
  });
});
