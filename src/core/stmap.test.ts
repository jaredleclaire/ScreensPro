import { describe, expect, it } from 'vitest';
import { layoutDelivery, newDelivery, type DeliveryLayout, type Region } from './delivery';
import { addScreens, newDesignRaster } from './design';
import { concat, encodeExr, zipFilter } from './exr';
import { emptyProject } from './project';
import { DEFAULT_STMAP, mapPoint, stMap, type StMap } from './stmap';
import type { FixedScreen, LedScreen } from './types';

const screen = (id: string, mmW: number, mmH: number): FixedScreen => ({
  id, name: id, tags: [], color: '#fff', notes: '', kind: 'projection', pxW: 1920, pxH: 1080, mmW, mmH,
});

const region = (over: Partial<Region>): Region => ({
  id: 'r', screen: screen('r', 1, 1), source: 'scaled', rotated: false,
  src: { x: 100, y: 50, width: 40, height: 20 }, dst: { x: 8, y: 4, width: 40, height: 20 }, ...over,
});

/** Render a whole map into per-channel rows, for inspection. */
function render(map: StMap) {
  return Array.from({ length: map.height }, (_, y) => {
    const rows = [0, 1, 2, 3].map(() => new Float32Array(map.width));
    map.fillRow(y, rows);
    return rows;
  });
}

describe('mapPoint', () => {
  it('maps one to one when unrotated and unscaled', () => {
    const r = region({});
    expect(mapPoint(r, 'designToDelivery', 8.5, 4.5)).toEqual({ x: 100.5, y: 50.5 });
    expect(mapPoint(r, 'deliveryToDesign', 139.5, 69.5)).toEqual({ x: 47.5, y: 23.5 });
  });
  it('turns a rotated region 90 degrees clockwise', () => {
    // 40x20 screen placed as 20x40. Its top-left lands at the region's top-right.
    const r = region({ rotated: true, dst: { x: 8, y: 4, width: 20, height: 40 } });
    expect(mapPoint(r, 'designToDelivery', 27.5, 4.5)).toEqual({ x: 100.5, y: 50.5 }); // top-right -> screen top-left
    expect(mapPoint(r, 'designToDelivery', 27.5, 43.5)).toEqual({ x: 139.5, y: 50.5 }); // bottom-right -> screen top-right
    expect(mapPoint(r, 'designToDelivery', 8.5, 4.5)).toEqual({ x: 100.5, y: 69.5 }); // top-left -> screen bottom-left
  });
  it('scales when the delivery holds the screen at a different size', () => {
    const r = region({ source: 'native', dst: { x: 0, y: 0, width: 80, height: 40 } });
    expect(mapPoint(r, 'designToDelivery', 1, 1)).toEqual({ x: 100.5, y: 50.5 });
    expect(mapPoint(r, 'designToDelivery', 80, 40)).toEqual({ x: 140, y: 70 });
  });
  it('round-trips in both directions, rotated or not', () => {
    for (const r of [region({}), region({ rotated: true, dst: { x: 8, y: 4, width: 20, height: 40 } }), region({ rotated: true, source: 'native', dst: { x: 3, y: 9, width: 60, height: 120 } })]) {
      const there = mapPoint(r, 'deliveryToDesign', 117.25, 61.75);
      const back = mapPoint(r, 'designToDelivery', there.x, there.y);
      expect(back.x).toBeCloseTo(117.25, 9);
      expect(back.y).toBeCloseTo(61.75, 9);
    }
  });
});

describe('stMap', () => {
  const layout: DeliveryLayout = {
    rasterName: 'D', designSize: { width: 200, height: 100 }, size: { width: 60, height: 30 }, candidates: [], missing: [], fill: 0, arrangement: 'pack', unplaced: [],
    regions: [region({})],
  };

  it('writes U and V with Nuke conventions by default, and alpha as coverage', () => {
    const map = stMap(layout, 'designToDelivery', DEFAULT_STMAP);
    expect([map.width, map.height, map.source]).toEqual([60, 30, { width: 200, height: 100 }]);
    const px = render(map);
    const [r, g, b, a] = px[4].map((row) => row[8]);
    expect(r).toBeCloseTo(100.5 / 200, 6);
    expect(g).toBeCloseTo(1 - 50.5 / 100, 6); // V measured from the bottom
    expect(b).toBe(0);
    expect(a).toBe(1);
    // Outside the screen everything is zero.
    expect(px[0].map((row) => row[0])).toEqual([0, 0, 0, 0]);
    expect(px[4][3][7]).toBe(0);
    expect(px[4][3][47]).toBe(1);
    expect(px[4][3][48]).toBe(0);
  });
  it('supports a top origin and edge-to-edge normalization', () => {
    const top = render(stMap(layout, 'designToDelivery', { vOrigin: 'top', normalize: 'center' }));
    expect(top[4][1][8]).toBeCloseTo(50.5 / 100, 6);
    const edge = render(stMap(layout, 'designToDelivery', { vOrigin: 'top', normalize: 'edge' }));
    expect(edge[4][0][8]).toBeCloseTo(100 / 199, 6);
    expect(edge[4][1][8]).toBeCloseTo(50 / 99, 6);
  });
  it('makes the reverse map at design size', () => {
    const map = stMap(layout, 'deliveryToDesign', { vOrigin: 'top', normalize: 'center' });
    expect([map.width, map.height]).toEqual([200, 100]);
    const px = render(map);
    expect(px[50][0][100]).toBeCloseTo(8.5 / 60, 6);
    expect(px[50][1][100]).toBeCloseTo(4.5 / 30, 6);
    expect(px[49][3][100]).toBe(0);
  });
  describe('with tiles removed', () => {
    // 4 x 2 tiles over the 40 x 20 region: each tile is 10 x 10 design pixels. Top-left tile removed.
    const led: LedScreen = { id: 'w', name: 'w', tags: [], color: '#fff', notes: '', kind: 'led', tile: { name: 't', pxW: 10, pxH: 10, mmW: 500, mmH: 500 }, cols: 4, rows: 2, removed: [{ col: 0, row: 0 }] };
    const alpha = (l: DeliveryLayout, direction: 'designToDelivery' | 'deliveryToDesign') => render(stMap(l, direction, DEFAULT_STMAP)).map((rows) => rows[3]);

    it('leaves removed tiles empty in the delivery map', () => {
      const px = render(stMap({ ...layout, regions: [region({ screen: led })] }, 'designToDelivery', DEFAULT_STMAP));
      // The tile covers delivery x 8-17, y 4-13.
      expect(px[4].map((row) => row[8])).toEqual([0, 0, 0, 0]);
      expect(px[13][3][17]).toBe(0);
      expect(px[13][3][18]).toBe(1);
      expect(px[14][3][17]).toBe(1);
      expect(px.flatMap((rows) => [...rows[3]]).reduce((n, v) => n + v, 0)).toBe(40 * 20 - 100);
    });
    it('leaves them empty in the reverse map', () => {
      const a = alpha({ ...layout, regions: [region({ screen: led })] }, 'deliveryToDesign');
      expect(a[50][100]).toBe(0);
      expect(a[59][109]).toBe(0);
      expect(a[60][109]).toBe(1);
      expect(a[59][110]).toBe(1);
    });
    it('follows a rotated screen', () => {
      // Placed 20 wide by 40 tall: the screen's top-left tile lands at the region's top-right.
      const a = alpha({ ...layout, regions: [region({ screen: led, rotated: true, dst: { x: 8, y: 4, width: 20, height: 40 } })] }, 'designToDelivery');
      expect(a[4][27]).toBe(0);
      expect(a[13][18]).toBe(0);
      expect(a[4][17]).toBe(1);
      expect(a[14][27]).toBe(1);
      expect(a[4][8]).toBe(1);
    });
  });
  it('covers every delivery pixel of a real layout exactly once per screen', () => {
    const p = emptyProject();
    p.settings = { ...p.settings, density: 10, unit: 'cm', roundToEven: false };
    p.screens = [screen('a', 400, 50), screen('b', 50, 400), screen('c', 120, 80)];
    p.designRasters = [addScreens(newDesignRaster('D', p.settings), p.screens, ['a', 'b', 'c'], 4)];
    const l = layoutDelivery(p, { ...newDelivery('X', p.designRasters[0].id), allowRotation: true, padding: 2 })!;
    const covered = render(stMap(l, 'designToDelivery', DEFAULT_STMAP)).reduce((n, rows) => n + rows[3].reduce((m, v) => m + v, 0), 0);
    expect(covered).toBe(l.regions.reduce((n, r) => n + r.dst.width * r.dst.height, 0));
  });
});

// ---------------------------------------------------------------- EXR

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}

/** Undo zipFilter. */
function unfilter(d: Uint8Array): Uint8Array {
  const t = d.slice();
  for (let i = 1; i < t.length; i++) t[i] = (t[i - 1] + t[i] - 128) & 0xff;
  const out = new Uint8Array(t.length);
  const half = (t.length + 1) >> 1;
  for (let i = 0, a = 0, b = half; i < t.length; ) {
    out[i++] = t[a++];
    if (i < t.length) out[i++] = t[b++];
  }
  return out;
}

/** Just enough of a reader to check our own files: returns channel rows per scanline. */
async function decode(file: Uint8Array<ArrayBuffer>) {
  const view = new DataView(file.buffer);
  expect(view.getUint32(0, true)).toBe(20000630);
  expect(view.getUint32(4, true)).toBe(2);
  let p = 8;
  const str = () => {
    let s = '';
    while (file[p]) s += String.fromCharCode(file[p++]);
    p++;
    return s;
  };
  const attrs: Record<string, { type: string; at: number; size: number }> = {};
  for (;;) {
    const name = str();
    if (!name) break;
    const type = str();
    const size = view.getInt32(p, true);
    attrs[name] = { type, at: p + 4, size };
    p += 4 + size;
  }
  const channels: string[] = [];
  let c = attrs.channels.at;
  while (file[c]) {
    let s = '';
    while (file[c]) s += String.fromCharCode(file[c++]);
    channels.push(s);
    c += 1 + 16;
  }
  const width = view.getInt32(attrs.dataWindow.at + 8, true) + 1;
  const height = view.getInt32(attrs.dataWindow.at + 12, true) + 1;
  const zip = file[attrs.compression.at] === 3;
  const lines = zip ? 16 : 1;
  const blocks = Math.ceil(height / lines);
  const lineSize = width * 4 * channels.length;
  const rows: Float32Array[][] = [];
  for (let b = 0; b < blocks; b++) {
    const at = Number(view.getBigUint64(p + b * 8, true));
    const y = view.getInt32(at, true);
    const size = view.getInt32(at + 4, true);
    expect(y).toBe(b * lines);
    const n = Math.min(lines, height - y);
    let data: Uint8Array = file.slice(at + 8, at + 8 + size);
    if (zip && size < n * lineSize) data = unfilter(await inflate(data as Uint8Array<ArrayBuffer>));
    expect(data.length).toBe(n * lineSize);
    for (let l = 0; l < n; l++)
      rows.push(channels.map((_, k) => new Float32Array(data.slice(l * lineSize + k * width * 4, l * lineSize + (k + 1) * width * 4).buffer)));
  }
  return { width, height, channels, attrs, rows };
}

describe('exr', () => {
  const image = (compression: 'zip' | 'none', width = 37, height = 41) => ({
    width, height, compression, channels: ['R', 'G', 'B', 'A'],
    fillRow: (y: number, [r, g, b, a]: Float32Array[]) => {
      for (let x = 0; x < width; x++) {
        r[x] = (x + 0.5) / width;
        g[x] = 1 - (y + 0.5) / height;
        b[x] = x === y ? 0.25 : 0;
        a[x] = 1;
      }
    },
  });

  it('filters bytes the way OpenEXR expects', () => {
    // Halves interleaved to [1,3,5,2,4], then deltas offset by 128.
    expect([...zipFilter(new Uint8Array([1, 2, 3, 4, 5]))]).toEqual([1, 130, 130, 125, 130]);
    expect([...unfilter(zipFilter(new Uint8Array([9, 200, 0, 255, 17, 3])))]).toEqual([9, 200, 0, 255, 17, 3]);
  });

  for (const compression of ['zip', 'none'] as const)
    it(`round-trips a ${compression} image`, async () => {
      const file = concat(await encodeExr(image(compression)));
      const d = await decode(file);
      expect([d.width, d.height]).toEqual([37, 41]);
      expect(d.channels).toEqual(['A', 'B', 'G', 'R']);
      expect(d.attrs.channels.type).toBe('chlist');
      expect(Object.keys(d.attrs)).toEqual(['channels', 'compression', 'dataWindow', 'displayWindow', 'lineOrder', 'pixelAspectRatio', 'screenWindowCenter', 'screenWindowWidth']);
      const [a, b, g, r] = d.rows[20];
      expect(a[5]).toBe(1);
      expect(b[20]).toBe(0.25);
      expect(b[21]).toBe(0);
      expect(g[0]).toBeCloseTo(1 - 20.5 / 41, 6);
      expect(r[36]).toBeCloseTo(36.5 / 37, 6);
      expect(d.rows).toHaveLength(41);
    });

  it('compresses smooth maps', async () => {
    const raw = concat(await encodeExr(image('none', 256, 256))).length;
    const packed = concat(await encodeExr(image('zip', 256, 256))).length;
    expect(packed).toBeLessThan(raw / 3);
  });
});
