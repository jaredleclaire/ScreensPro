import { describe, expect, it } from 'vitest';
import { sceneBounds, screenCorners } from '../viewer/viewer.js';

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5));

describe('3D viewer screens', () => {
  it('positions a screen by the center of its bottom edge, facing the audience', () => {
    const [bl, br, tr, tl] = screenCorners({ name: 's', color: '#fff', w: 4, h: 2, x: 1, y: 3, z: 5, rx: 0, ry: 0, rz: 0 });
    close(bl, [-1, 3, 5]);
    close(br, [3, 3, 5]);
    close(tr, [3, 5, 5]);
    close(tl, [-1, 5, 5]);
  });

  it('pans a screen about its center line, positive toward +X', () => {
    const [bl, br] = screenCorners({ name: 's', color: '#fff', w: 2, h: 1, x: 0, y: 0, z: 0, rx: 0, ry: 90, rz: 0 });
    // Facing +X, the screen's own left edge is toward the audience.
    close(bl, [0, 0, 1]);
    close(br, [0, 0, -1]);
  });

  it('bounds the scene, always down to the floor', () => {
    const b = sceneBounds({ screens: [{ name: 's', color: '#fff', w: 4, h: 2, x: 0, y: 3, z: -2, rx: 0, ry: 0, rz: 0 }] });
    close(b.min, [-2, 0, -2]);
    close(b.max, [2, 5, -2]);
  });
});
