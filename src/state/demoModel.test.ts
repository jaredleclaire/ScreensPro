import { describe, expect, it } from 'vitest';
import { demoProject } from '../core/project';
import { modelSurfaces, resolveSurfaces } from '../core/surfaces';
import { decodeBase64, readGlb } from '../viewer/viewer.js';
import inlined from '../../demo/demo-stage.glb?inline';
import { DEMO_MODEL, demoProjectWithModel, isDemoModelWaiting } from './demoModel';

const glb = readGlb(decodeBase64(inlined.slice(inlined.indexOf(',') + 1)));

describe('demo set model', () => {
  it('states the file’s own counts', () => {
    expect({ meshes: DEMO_MODEL.meshes, triangles: DEMO_MODEL.triangles, textures: DEMO_MODEL.textures }).toEqual(glb.stats);
  });

  it('puts every demo screen’s pattern on a surface with UVs that fill it', () => {
    const screens = demoProject().screens;
    const resolved = resolveSurfaces(modelSurfaces(glb), screens, {});
    for (const s of screens) {
      const on = resolved.filter((r) => r.screenId === s.id);
      expect(on.length, s.name).toBeGreaterThan(0);
      expect(on.every((r) => r.uv === 'fill'), s.name).toBe(true);
    }
  });

  it('marks only a fresh demo model as waiting for the file', () => {
    const p = demoProjectWithModel();
    expect(isDemoModelWaiting(p.model)).toBe(true);
    expect(isDemoModelWaiting({ ...p.model! })).toBe(false);
    expect(isDemoModelWaiting(null)).toBe(false);
  });
});
