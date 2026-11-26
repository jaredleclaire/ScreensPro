import { layoutDelivery } from '../core/delivery';
import { placeEntries, rasterSize } from '../core/design';
import { nativeRes, pitchMm, sizeMm } from '../core/screen';
import { designSize } from '../core/scale';
import type { Project, Screen, Size } from '../core/types';
import { fromMm } from '../core/units';
import { DEFAULT_FONT, drawOrigin, drawScreenMatte, drawScreenPattern, type PatternOptions } from './pattern';

/** 'native' and 'screen-design' are one screen each; 'design' and 'delivery' are whole rasters. */
export type JobKind = 'native' | 'screen-design' | 'design' | 'delivery';

/** One image the generator can produce. */
export interface PatternJob {
  id: string;
  kind: JobKind;
  /** True for the black-and-white matte of a raster. */
  matte: boolean;
  title: string;
  detail: string;
  fileName: string;
  width: number;
  height: number;
  /** Draw at full size into a context; `px` is one output pixel in pattern units. */
  draw: (ctx: CanvasRenderingContext2D, px: number) => void;
}

export interface JobOptions {
  pattern: PatternOptions;
  /** Leave the area around screens transparent instead of black. */
  transparent: boolean;
  version: number;
  include: Record<JobKind, boolean> & { matte: boolean };
}

/** Lower-case, dash-separated, safe in any file system. */
export const slug = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled';

/** A screen placed in a raster: unrotated size, where it goes, and whether it is turned 90 degrees clockwise. */
interface Slot {
  screen: Screen;
  x: number;
  y: number;
  /** Size before rotation. */
  w: number;
  h: number;
  rotated: boolean;
  caption: string[];
}

/**
 * Put black behind everything drawn so far. Done last rather than first because
 * removed tiles are cut out of a screen after it is drawn.
 */
function backBlack(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawSlots(ctx: CanvasRenderingContext2D, px: number, width: number, height: number, slots: Slot[], o: JobOptions, matte: boolean): void {
  for (const s of slots) {
    ctx.save();
    if (s.rotated) {
      // Placed size is h wide by w tall; the pattern's top edge runs down the right side.
      ctx.translate(s.x + s.h, s.y);
      ctx.rotate(Math.PI / 2);
    } else ctx.translate(s.x, s.y);
    ctx.beginPath();
    ctx.rect(0, 0, s.w, s.h);
    ctx.clip();
    if (matte) drawScreenMatte(ctx, s.screen, s.w, s.h);
    else drawScreenPattern(ctx, s.screen, s.w, s.h, o.pattern, px, s.caption);
    ctx.restore();

    if (!matte && o.pattern.coordinates) {
      // The origin mark sits on the region's top-left in raster space, whatever the rotation.
      const w = s.rotated ? s.h : s.w;
      const h = s.rotated ? s.w : s.h;
      ctx.save();
      ctx.beginPath();
      ctx.rect(s.x, s.y, w, h);
      ctx.clip();
      drawOrigin(ctx, s.x, s.y, w, h, px, o.pattern.fontFamily ?? DEFAULT_FONT);
      ctx.restore();
    }
  }
  if (matte || !o.transparent) backBlack(ctx, width, height);
}

/** Every image the current project and options call for, in a stable order. */
export function buildJobs(project: Project, o: JobOptions): PatternJob[] {
  const jobs: PatternJob[] = [];
  const v = `v${String(Math.max(0, Math.round(o.version))).padStart(2, '0')}`;
  const unit = project.settings.displayUnit;
  const res = (w: number, h: number) => `${w} × ${h}`;

  /** One screen on its own at the given size, with its matte when mattes are wanted. */
  const single = (kind: 'native' | 'screen-design', tag: string, screen: Screen, size: Size, caption: string[]) => {
    const { width, height } = size;
    jobs.push({
      id: `${kind}:${screen.id}`,
      kind,
      matte: false,
      title: screen.name,
      detail: res(width, height),
      fileName: `${slug(screen.name)}_${tag}_${width}x${height}_${v}.png`,
      width,
      height,
      draw: (ctx, px) => {
        drawScreenPattern(ctx, screen, width, height, o.pattern, px, caption);
        if (!o.transparent) backBlack(ctx, width, height);
      },
    });
    // Solid white unless tiles have been removed from the screen.
    if (o.include.matte)
      jobs.push({
        id: `${kind}:${screen.id}:matte`,
        kind,
        matte: true,
        title: `${screen.name} matte`,
        detail: res(width, height),
        fileName: `${slug(screen.name)}_${tag}_matte_${width}x${height}_${v}.png`,
        width,
        height,
        draw: (ctx) => {
          drawScreenMatte(ctx, screen, width, height);
          backBlack(ctx, width, height);
        },
      });
  };

  if (o.include.native)
    for (const screen of project.screens) {
      const n = nativeRes(screen);
      const mm = sizeMm(screen);
      const physical = `${fromMm(mm.width, unit).toFixed(2)} × ${fromMm(mm.height, unit).toFixed(2)} ${unit} · ${pitchMm(screen).toFixed(2)} mm pitch`;
      single('native', 'native', screen, n, [`${res(n.width, n.height)} native`, physical]);
    }

  // Each screen at the design resolution its own scaling gives, before any raster replaces it.
  if (o.include['screen-design'])
    for (const screen of project.screens) {
      const n = nativeRes(screen);
      const d = designSize(screen, project.settings);
      single('screen-design', 'design', screen, d, [`${res(d.width, d.height)} design`, `${res(n.width, n.height)} native`]);
    }

  const raster = (id: string, kind: JobKind, name: string, width: number, height: number, slots: Slot[]) => {
    const variants = [false, ...(o.include.matte ? [true] : [])];
    for (const matte of variants)
      jobs.push({
        id: `${id}${matte ? ':matte' : ''}`,
        kind,
        matte,
        title: matte ? `${name} matte` : name,
        detail: `${res(width, height)} · ${slots.length} ${slots.length === 1 ? 'screen' : 'screens'}`,
        fileName: `${slug(name)}_${kind}${matte ? '_matte' : ''}_${width}x${height}_${v}.png`,
        width,
        height,
        draw: (ctx, px) => drawSlots(ctx, px, width, height, slots, o, matte),
      });
  };

  if (o.include.design)
    for (const r of project.designRasters) {
      const placed = placeEntries(r, project.screens);
      if (!placed.length) continue;
      const size = rasterSize(r, placed);
      const slots = placed.map((p): Slot => {
        const n = nativeRes(p.screen);
        return { screen: p.screen, x: p.x, y: p.y, w: p.width, h: p.height, rotated: false, caption: [`${res(p.width, p.height)} design`, `${res(n.width, n.height)} native`] };
      });
      raster(`design:${r.id}`, 'design', r.name, size.width, size.height, slots);
    }

  if (o.include.delivery)
    for (const d of project.deliveries) {
      const layout = layoutDelivery(project, d);
      if (!layout || !layout.regions.length) continue;
      const slots = layout.regions.map((g): Slot => {
        const w = g.rotated ? g.dst.height : g.dst.width;
        const h = g.rotated ? g.dst.width : g.dst.height;
        const n = nativeRes(g.screen);
        const first = g.source === 'native' ? `${res(w, h)} native` : `${res(w, h)} design`;
        return { screen: g.screen, x: g.dst.x, y: g.dst.y, w, h, rotated: g.rotated, caption: [first, g.source === 'native' ? `design ${res(g.src.width, g.src.height)}` : `${res(n.width, n.height)} native`] };
      });
      raster(`delivery:${d.id}`, 'delivery', d.name, layout.size.width, layout.size.height, slots);
    }

  return jobs;
}

/** Largest canvas side and area browsers reliably allocate. */
export const MAX_SIDE = 16384;
export const MAX_AREA = 268_000_000;

export const tooLarge = (job: PatternJob) => job.width > MAX_SIDE || job.height > MAX_SIDE || job.width * job.height > MAX_AREA;

/** Render a job at full size to PNG bytes. */
export async function renderPng(job: PatternJob): Promise<Uint8Array<ArrayBuffer>> {
  if (tooLarge(job)) throw new Error(`${job.title} is ${job.width} × ${job.height}, which is larger than this browser can render`);
  const canvas = document.createElement('canvas');
  canvas.width = job.width;
  canvas.height = job.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create a drawing surface');
  job.draw(ctx, 1);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error(`Could not encode ${job.title} as PNG`);
  return new Uint8Array(await blob.arrayBuffer());
}
