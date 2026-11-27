import { describe, expect, it } from 'vitest';
import { newDelivery } from '../core/delivery';
import { addScreens, newDesignRaster } from '../core/design';
import { demoScreens } from '../core/testProject';
import { crc32, zip } from '../core/zip';
import { buildJobs, slug, tooLarge, type JobOptions } from './jobs';
import { isLight } from './logo';
import { DEFAULT_PATTERN, logoBox, parseHex, tileGrid } from './pattern';

const options: JobOptions = { pattern: DEFAULT_PATTERN, transparent: false, version: 3, include: { native: true, 'screen-design': true, design: true, delivery: true, matte: true } };

function project() {
  const p = demoScreens();
  p.designRasters.push(addScreens(newDesignRaster('Main Design', p.settings), p.screens, p.screens.map((s) => s.id), 0));
  p.deliveries.push(newDelivery('Full / all', p.designRasters[0].id));
  return p;
}

describe('pattern helpers', () => {
  it('uses real tiles for LED and square-ish cells otherwise', () => {
    const p = demoScreens();
    expect(tileGrid(p.screens[0])).toEqual({ cols: 24, rows: 10 });
    expect(tileGrid(p.screens[4])).toEqual({ cols: 14, rows: 8 }); // 16:9 projection
    expect(tileGrid({ ...p.screens[4], pxW: 1080, pxH: 1920 } as typeof p.screens[4])).toEqual({ cols: 8, rows: 14 });
  });
  it('fits a logo above the label, or in the middle when there is no label', () => {
    // A wide logo on a wide screen is limited by width; it sits in the band above the name.
    expect(logoBox(1000, 500, 400, 100, true)).toEqual({ vertical: false, cx: 0, cy: -180, width: 340, height: 85 });
    // A square logo is limited by height.
    expect(logoBox(1000, 500, 200, 200, true)).toMatchObject({ width: 85, height: 85 });
    expect(logoBox(1000, 500, 200, 200, false)).toMatchObject({ cy: 0, width: 200, height: 200 });
    // A tall screen is read sideways, so the logo is laid out along its length.
    expect(logoBox(200, 1000, 400, 100, true)).toMatchObject({ vertical: true, cy: -72, width: 136, height: 34 });
  });

  it('spots a logo too light for white paper, ignoring transparent pixels', () => {
    const px = (...p: number[][]) => new Uint8ClampedArray(p.flat());
    expect(isLight(px([255, 255, 255, 255], [0, 0, 0, 0], [0, 0, 0, 0]))).toBe(true);
    expect(isLight(px([20, 20, 20, 255], [255, 255, 255, 30]))).toBe(false);
    expect(isLight(px([0, 0, 0, 0]))).toBe(false);
  });

  it('parses colors', () => {
    expect(parseHex('#3b82f6')).toEqual([59, 130, 246]);
    expect(parseHex('#fff')).toEqual([255, 255, 255]);
    expect(parseHex('rebeccapurple')).toEqual([128, 128, 128]);
  });
  it('makes safe file names', () => {
    expect(slug('IMAG left')).toBe('imag-left');
    expect(slug(' Full / all ')).toBe('full-all');
    expect(slug('///')).toBe('untitled');
  });
});

describe('jobs', () => {
  it('lists native, design and delivery images with mattes', () => {
    const jobs = buildJobs(project(), options);
    expect(jobs.filter((j) => j.kind === 'native' && !j.matte)).toHaveLength(6);
    expect(jobs.filter((j) => j.kind === 'native' && j.matte)).toHaveLength(6);
    expect(jobs[1].fileName).toBe('upstage-wall_native_matte_4608x1920_v03.png');
    // Each screen again at its own design resolution.
    const scaled = jobs.filter((j) => j.kind === 'screen-design');
    expect(scaled.map((j) => j.matte)).toEqual(Array.from({ length: 12 }, (_, i) => i % 2 === 1));
    expect(scaled[0].fileName).toBe('upstage-wall_design_1890x788_v03.png');
    expect(scaled[1].fileName).toBe('upstage-wall_design_matte_1890x788_v03.png');
    expect(jobs.filter((j) => j.kind === 'design').map((j) => j.fileName)).toEqual(['main-design_design_6646x944_v03.png', 'main-design_design_matte_6646x944_v03.png']);
    expect(jobs.filter((j) => j.kind === 'delivery').map((j) => j.matte)).toEqual([false, true]);
    expect(jobs[0].fileName).toBe('upstage-wall_native_4608x1920_v03.png');
    expect(new Set(jobs.map((j) => j.id)).size).toBe(jobs.length);
  });
  it('respects the include switches', () => {
    const jobs = buildJobs(project(), { ...options, include: { native: false, 'screen-design': false, design: true, delivery: false, matte: false } });
    expect(jobs.map((j) => j.kind)).toEqual(['design']);
  });
  it('flags images too large to render', () => {
    const [job] = buildJobs(project(), options);
    expect(tooLarge(job)).toBe(false);
    expect(tooLarge({ ...job, width: 20000 })).toBe(true);
    expect(tooLarge({ ...job, width: 16384, height: 16384 })).toBe(true);
  });
});

describe('zip', () => {
  it('computes CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
  it('writes a readable archive', () => {
    const a = new TextEncoder().encode('hello');
    const b = new Uint8Array([1, 2, 3]);
    const out = zip([{ name: 'a.txt', data: a }, { name: 'dir/b.bin', data: b }]);
    const view = new DataView(out.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(out.length).toBe(30 + 5 + 5 + (30 + 9 + 3) + (46 + 5) + (46 + 9) + 22);

    // End of central directory: two entries, pointing at a central header.
    const end = out.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    const central = view.getUint32(end + 16, true);
    expect(view.getUint32(central, true)).toBe(0x02014b50);
    expect(view.getUint32(central + 16, true)).toBe(crc32(a));

    // The second central entry points at the second local header, whose data follows its name.
    const second = central + 46 + 5;
    const local = view.getUint32(second + 42, true);
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect([...out.slice(local + 30 + 9, local + 30 + 9 + 3)]).toEqual([1, 2, 3]);
  });
});
