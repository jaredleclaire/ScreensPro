import { describe, expect, it } from 'vitest';
import { glb, triangle } from '../viewer/glbFixture';
import { readGlb } from '../viewer/viewer.js';
import { frontTriangles } from './frontUnderlay';

describe('Front view triangles', () => {
  it('projects the model to front-view millimeters in its material color, or its screen color', () => {
    const model = readGlb(triangle());
    // Node scaled by 2 and moved to x = 10 m; red base plus green emission.
    expect(frontTriangles(model, () => undefined)).toEqual([{ points: [10000, 0, 12000, 0, 10000, 2000], color: '#ffff00', z: 0 }]);
    expect(frontTriangles(model, (object, material) => (object === 'Object 2' && material === 'Material 1' ? '#336699' : undefined))[0].color).toBe('#336699');
  });

  it('darkens faces turned away from the front and draws the farthest first', () => {
    const bin = new Uint8Array(6 * 12);
    const dv = new DataView(bin.buffer);
    // A face lying flat at y = 0 (z 0 to -1), then one facing the front at z = 1.
    [[0, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1], [1, 0, 1], [0, 1, 1]].flat().forEach((n, i) => dv.setFloat32(i * 4, n, true));
    const model = readGlb(
      glb(
        {
          asset: { version: '2.0' },
          nodes: [{ mesh: 0 }],
          meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
          materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] } }],
          accessors: [{ bufferView: 0, componentType: 5126, count: 6, type: 'VEC3' }],
          bufferViews: [{ buffer: 0, byteLength: bin.length }],
          buffers: [{ byteLength: bin.length }],
        },
        bin,
      ),
    );
    const [flat, front] = frontTriangles(model, () => undefined);
    expect(flat.z).toBeLessThan(front.z);
    expect(flat.color).toBe('#666666');
    expect(front.color).toBe('#ffffff');
  });
});
