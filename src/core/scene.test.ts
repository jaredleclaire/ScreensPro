import { describe, expect, it } from 'vitest';
import { sceneBounds, screenCorners } from '../viewer/viewer.js';
import { demoProject, parseProject, serializeProject } from './project';
import { sceneFor } from './scene';

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5));

describe('3D scene', () => {
  it('converts placed screens to meters and counts the rest', () => {
    const p = demoProject();
    delete p.screens[6].placement;
    const { scene, unplaced } = sceneFor(p.screens);
    expect(unplaced).toBe(1);
    expect(scene.screens).toHaveLength(6);
    expect(scene.screens[0]).toMatchObject({ name: 'Upstage wall', w: 12, h: 5, x: 0, y: 1, z: 0, ry: 0 });
  });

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

  it('keeps positions through a save and reload, and loads screens without one', () => {
    const p = demoProject();
    delete p.screens[1].placement;
    const loaded = parseProject(serializeProject(p));
    expect(loaded.screens[0].placement).toEqual(p.screens[0].placement);
    expect(loaded.screens[1].placement).toBeUndefined();
    expect(loaded).toEqual(p);
  });
});
