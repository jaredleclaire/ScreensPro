import { describe, expect, it } from 'vitest';
import { pack, type PackItem, type PackResult } from './pack';

const item = (id: string, width: number, height: number, canRotate = false): PackItem => ({ id, width, height, canRotate });
const area = (r: PackResult) => r.width * r.height;

/** Every item placed once, inside the bounds, at least `padding` apart, on the alignment grid. */
function check(items: PackItem[], r: PackResult, padding = 0, align = 1) {
  expect(r.placements.size).toBe(items.length);
  const placed = items.map((it) => ({ it, p: r.placements.get(it.id)! }));
  for (const { it, p } of placed) {
    expect([p.width, p.height]).toEqual(p.rotated ? [it.height, it.width] : [it.width, it.height]);
    if (p.rotated) expect(it.canRotate).toBe(true);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.x + p.width).toBeLessThanOrEqual(r.width);
    expect(p.y + p.height).toBeLessThanOrEqual(r.height);
    expect(p.x % align).toBe(0);
    expect(p.y % align).toBe(0);
  }
  for (let i = 0; i < placed.length; i++)
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i].p;
      const b = placed[j].p;
      const apart = a.x + a.width + padding <= b.x || b.x + b.width + padding <= a.x || a.y + a.height + padding <= b.y || b.y + b.height + padding <= a.y;
      expect(apart, `${placed[i].it.id} and ${placed[j].it.id} too close`).toBe(true);
    }
}

describe('pack', () => {
  it('handles nothing and a single item', () => {
    expect(pack([], { padding: 4, align: 1 })).toEqual({ width: 0, height: 0, placements: new Map() });
    const r = pack([item('a', 300, 200)], { padding: 16, align: 1 });
    expect([r.width, r.height]).toEqual([300, 200]);
    expect(r.placements.get('a')).toEqual({ x: 0, y: 0, width: 300, height: 200, rotated: false });
  });

  it('finds a perfect packing when one exists', () => {
    const items = [item('a', 100, 100), item('b', 100, 50), item('c', 100, 50)];
    const r = pack(items, { padding: 0, align: 1 });
    check(items, r);
    expect(area(r)).toBe(20000);
  });

  it('fills a rectangle cut into mixed pieces', () => {
    // 400x300 cut into five pieces
    const items = [item('a', 250, 200), item('b', 150, 200), item('c', 100, 100), item('d', 200, 100), item('e', 100, 100)];
    const r = pack(items, { padding: 0, align: 1 });
    check(items, r);
    expect(area(r)).toBe(120000);
  });

  it('rotates only items that allow it', () => {
    const locked = [item('a', 100, 20), item('b', 20, 100)];
    const r1 = pack(locked, { padding: 0, align: 1 });
    check(locked, r1);
    expect(area(r1)).toBe(12000);

    const free = [item('a', 100, 20, true), item('b', 20, 100, true)];
    const r2 = pack(free, { padding: 0, align: 1 });
    check(free, r2);
    expect(area(r2)).toBe(4000);
    expect([...r2.placements.values()].filter((p) => p.rotated).length).toBe(1);
  });

  it('does not rotate when it gains nothing worthwhile', () => {
    const items = [item('a', 1890, 788, true), item('b', 2520, 158, true), item('c', 158, 944, true), item('d', 158, 944, true)];
    const r = pack(items, { padding: 0, align: 1 });
    check(items, r);
    expect([...r.placements.values()].some((p) => p.rotated)).toBe(false);
  });

  it('keeps padding between items but not around the outside', () => {
    const items = [item('a', 10, 10), item('b', 10, 10)];
    const r = pack(items, { padding: 4, align: 1 });
    check(items, r, 4);
    expect(area(r)).toBe(240); // 24 x 10
  });

  it('places items on the alignment grid', () => {
    const items = [item('a', 30, 30), item('b', 50, 21), item('c', 13, 40), item('d', 27, 9)];
    const r = pack(items, { padding: 3, align: 8 });
    check(items, r, 3, 8);
  });

  it('packs a varied set tightly and deterministically', () => {
    // Deterministic pseudo-random sizes, including long thin strips.
    let seed = 7;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const items = Array.from({ length: 40 }, (_, i) =>
      i % 8 === 0 ? item(`s${i}`, 600 + Math.floor(rand() * 900), 8 + Math.floor(rand() * 24), true) : item(`s${i}`, 40 + Math.floor(rand() * 400), 40 + Math.floor(rand() * 300), i % 2 === 0),
    );
    const r = pack(items, { padding: 8, align: 2 });
    check(items, r, 8, 2);
    const used = items.reduce((n, it) => n + it.width * it.height, 0);
    expect(used / area(r)).toBeGreaterThan(0.75);
    expect(pack(items, { padding: 8, align: 2 })).toEqual(r);
  });
});
