import { describe, expect, it } from 'vitest';
import { parseProject, serializeProject } from '../core/project';
import { demoScreens } from '../core/testProject';
import { encodeBase64, modelBytes, sceneFor } from '../core/scene';
import { triangle, glb } from './glbFixture';
import { decodeBase64, readGlb } from './viewer.js';

describe('GLB reader', () => {
  it('reads geometry, materials and the node hierarchy', () => {
    const model = readGlb(triangle());
    expect(model.stats).toEqual({ meshes: 1, triangles: 1, textures: 0 });
    const [p] = model.prims;
    expect([...p.positions]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    expect([...p.uvs!]).toEqual([0, 1, 1, 1, 0, 0]);
    expect([...p.indices!]).toEqual([0, 1, 2]);
    // No normals in the file: they are computed, facing +Z for this winding.
    expect([...p.normals.slice(0, 3)]).toEqual([0, 0, 1]);
    expect(p.material.base).toEqual([1, 0, 0, 1]);
    expect(p.material.emissive).toEqual([0, 1, 0]);
    // Parent translation and child scale both apply.
    expect(model.bounds).toEqual({ min: [10, 0, 0], max: [12, 2, 0] });
  });

  it('explains files it cannot show', () => {
    expect(() => readGlb(new TextEncoder().encode('this is an obj file, not a glb'))).toThrow(/not a binary glTF/);
    expect(() => readGlb(triangle({ extensionsRequired: ['KHR_draco_mesh_compression'] }))).toThrow(/Draco compression/);
    expect(() => readGlb(glb({ asset: { version: '2.0' }, scenes: [{ nodes: [] }], nodes: [] }))).toThrow(/no meshes/);
  });

  it('round-trips through base64 and a project file', () => {
    const bytes = triangle();
    const data = encodeBase64(bytes);
    expect([...decodeBase64(data)]).toEqual([...bytes]);

    const p = demoScreens();
    p.model = { name: 'set.glb', data, ...readGlb(bytes).stats };
    expect(modelBytes(p.model)).toBe(bytes.length);
    const loaded = parseProject(serializeProject(p));
    expect(loaded.model).toEqual(p.model);
    // Projects saved before models existed load with none.
    const old = JSON.parse(serializeProject(p));
    delete old.model;
    expect(parseProject(JSON.stringify(old)).model).toBeNull();
  });

  it('shows the model once its data has loaded, and nothing before', () => {
    const model = { name: 'set.glb', data: 'AAAA', meshes: 1, triangles: 1, textures: 0 };
    const camera = { yaw: 1, pitch: 0, dist: 10, target: [0, 0, 0] as [number, number, number] };
    expect(sceneFor(model)).toEqual({ screens: [], model: 'AAAA' });
    expect(sceneFor(model, { camera })).toEqual({ screens: [], model: 'AAAA', camera });
    expect(sceneFor(model, { background: '#112233' })).toEqual({ screens: [], model: 'AAAA', background: '#112233' });
    expect(sceneFor({ ...model, data: '' })).toBeNull();
    expect(sceneFor(null)).toBeNull();
  });
});
