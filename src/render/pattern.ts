import { nativeRes, removedTiles } from '../core/screen';
import type { Screen } from '../core/types';

export interface PatternOptions {
  /** Alternate two shades per tile; off gives a flat fill. */
  checker: boolean;
  /** Column,row number in each tile. */
  tileNumbers: boolean;
  /** Corner-to-corner diagonals, center cross and circle, for checking geometry. */
  guides: boolean;
  /** One-pixel white outline on the outermost pixels. */
  border: boolean;
  /** Screen name and sizes. */
  labels: boolean;
  /** In rasters: a mark on each screen's top-left corner with its (x,y) position. */
  coordinates: boolean;
  /** CSS font family for all pattern text. The font must already be loaded. */
  fontFamily?: string;
  /** Drawn on every screen when given. The image must already be loaded. */
  logo?: { image: CanvasImageSource; width: number; height: number };
}

/** Used when no family is given. The app passes the bundled pattern font. */
export const DEFAULT_FONT = 'ui-monospace, monospace';

export const DEFAULT_PATTERN: PatternOptions = { checker: true, tileNumbers: true, guides: true, border: true, labels: true, coordinates: true };

/** Cells of the pattern: real tiles for LED, otherwise roughly square cells eight rows high. */
export function tileGrid(screen: Screen): { cols: number; rows: number } {
  if (screen.kind === 'led') return { cols: Math.max(1, Math.round(screen.cols)), rows: Math.max(1, Math.round(screen.rows)) };
  const { width, height } = nativeRes(screen);
  const rows = width >= height ? 8 : Math.max(1, Math.round((8 * height) / width));
  const cols = width >= height ? Math.max(1, Math.round((8 * width) / height)) : 8;
  return { cols, rows };
}

/** Parse #rgb or #rrggbb; anything else falls back to mid gray. */
export function parseHex(color: string): [number, number, number] {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return [128, 128, 128];
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

const rgb = (c: [number, number, number], scale = 1) => `rgb(${c.map((v) => Math.round(v * scale)).join(',')})`;

/**
 * Where a logo goes on a screen of w by h, as a rectangle centered on (cx, cy) in the same
 * turned frame the label uses: tall screens are read sideways, so `vertical` means the
 * frame is rotated a quarter turn counter-clockwise about the screen's center.
 * With the label on, the logo sits in the clear band above it; without, it takes the middle.
 */
export function logoBox(w: number, h: number, logoW: number, logoH: number, withLabel: boolean): { vertical: boolean; cx: number; cy: number; width: number; height: number } {
  const vertical = h > w * 1.5;
  const W = vertical ? h : w;
  const H = vertical ? w : h;
  const maxW = W * (withLabel ? 0.4 : 0.6);
  const maxH = H * (withLabel ? 0.17 : 0.4);
  const k = Math.min(maxW / Math.max(1, logoW), maxH / Math.max(1, logoH));
  return { vertical, cx: 0, cy: withLabel ? -H * 0.36 : 0, width: logoW * k, height: logoH * k };
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: NonNullable<PatternOptions['logo']>, w: number, h: number, px: number, withLabel: boolean): void {
  const box = logoBox(w, h, logo.width, logo.height, withLabel);
  // Too small to make out: leave it off rather than draw a smudge.
  if (box.height / px < 10) return;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  if (box.vertical) ctx.rotate(-Math.PI / 2);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(logo.image, box.cx - box.width / 2, box.cy - box.height / 2, box.width, box.height);
  ctx.restore();
}

/**
 * Draw one screen's test pattern into the rectangle (0, 0, w, h) of the
 * current transform. The caller positions, rotates and clips.
 *
 * `px` is the size of one output pixel in pattern units (1 at full size,
 * larger in a scaled-down preview), so hairlines stay visible when previewed.
 *
 * Removed tiles are left fully transparent, whatever was drawn there before,
 * and the outline follows the edge of the tiles that remain. The caller puts
 * its background behind the result.
 */
export function drawScreenPattern(ctx: CanvasRenderingContext2D, screen: Screen, w: number, h: number, o: PatternOptions, px: number, caption: string[]): void {
  const base = parseHex(screen.color);
  const { cols, rows } = tileGrid(screen);
  const line = Math.max(1, px);
  // Cell edges land on whole pixels so the checker is sharp.
  const cx = (c: number) => Math.round((c * w) / cols);
  const cy = (r: number) => Math.round((r * h) / rows);
  const gone = new Set(removedTiles(screen).map((t) => t.row * cols + t.col));
  const present = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows && !gone.has(r * cols + c);

  ctx.fillStyle = rgb(base);
  ctx.fillRect(0, 0, w, h);
  if (o.checker) {
    ctx.fillStyle = rgb(base, 0.5);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) if ((c + r) % 2 === 1) ctx.fillRect(cx(c), cy(r), cx(c + 1) - cx(c), cy(r + 1) - cy(r));
  }

  if (o.tileNumbers) {
    const size = Math.min(w / cols, h / rows) * 0.28;
    if (size / px >= 7) {
      ctx.font = `500 ${Math.min(size, 28 * px)}px ${o.fontFamily ?? DEFAULT_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      const inset = Math.min(size, 28 * px) * 0.35;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (present(c, r)) ctx.fillText(`${c + 1},${r + 1}`, cx(c) + inset, cy(r) + inset);
    }
  }

  if (o.guides) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
    ctx.moveTo(w, 0);
    ctx.lineTo(0, h);
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.45, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Labels are set in capitals throughout.
  if (o.labels) drawLabel(ctx, [screen.name, ...caption].map((line) => line.toUpperCase()), w, h, px, o.fontFamily ?? DEFAULT_FONT);

  if (o.logo) drawLogo(ctx, o.logo, w, h, px, o.labels);

  punchRemoved(ctx, screen, w, h);

  if (o.border) {
    ctx.fillStyle = '#fff';
    if (!gone.size) {
      ctx.fillRect(0, 0, w, line);
      ctx.fillRect(0, h - line, w, line);
      ctx.fillRect(0, 0, line, h);
      ctx.fillRect(w - line, 0, line, h);
    } else {
      // Outline every tile edge that faces a removed tile or the outside.
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          if (!present(c, r)) continue;
          const [x0, y0, x1, y1] = [cx(c), cy(r), cx(c + 1), cy(r + 1)];
          if (!present(c, r - 1)) ctx.fillRect(x0, y0, x1 - x0, line);
          if (!present(c, r + 1)) ctx.fillRect(x0, y1 - line, x1 - x0, line);
          if (!present(c - 1, r)) ctx.fillRect(x0, y0, line, y1 - y0);
          if (!present(c + 1, r)) ctx.fillRect(x1 - line, y0, line, y1 - y0);
        }
    }
  }
}

/** Clear the removed tiles of a screen drawn into (0, 0, w, h), leaving them transparent. */
function punchRemoved(ctx: CanvasRenderingContext2D, screen: Screen, w: number, h: number): void {
  const { cols, rows } = tileGrid(screen);
  for (const t of removedTiles(screen)) {
    const x = Math.round((t.col * w) / cols);
    const y = Math.round((t.row * h) / rows);
    ctx.clearRect(x, y, Math.round(((t.col + 1) * w) / cols) - x, Math.round(((t.row + 1) * h) / rows) - y);
  }
}

/** Matte of one screen in (0, 0, w, h): white where there are tiles, transparent where they are removed. */
export function drawScreenMatte(ctx: CanvasRenderingContext2D, screen: Screen, w: number, h: number): void {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  punchRemoved(ctx, screen, w, h);
}

/** Centered title with smaller lines beneath, turned to run along tall narrow screens. */
function drawLabel(ctx: CanvasRenderingContext2D, lines: string[], w: number, h: number, px: number, family: string): void {
  const vertical = h > w * 1.5;
  const W = vertical ? h : w;
  const H = vertical ? w : h;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  if (vertical) ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  const font = (size: number) => `700 ${size}px ${family}`;
  let size = H * 0.22;
  ctx.font = font(size);
  const fit = (W * 0.86) / Math.max(1, ctx.measureText(lines[0]).width);
  if (fit < 1) size *= fit;

  // Drop the smaller lines, then everything, as the screen gets too small to read them.
  const sub = size * 0.42;
  const shown = sub / px >= 6 ? lines : size / px >= 7 ? lines.slice(0, 1) : [];
  const heights = shown.map((_, i) => (i === 0 ? size : sub) * 1.25);
  let y = -heights.reduce((a, b) => a + b, 0) / 2;
  shown.forEach((text, i) => {
    const s = i === 0 ? size : sub;
    ctx.font = font(s);
    ctx.lineWidth = s * 0.14;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.fillStyle = '#fff';
    y += heights[i] / 2;
    ctx.strokeText(text, 0, y, W * 0.94);
    ctx.fillText(text, 0, y, W * 0.94);
    y += heights[i] / 2;
  });
  ctx.restore();
}

/** Text shown beside a screen's origin mark. */
export const coordinateLabel = (x: number, y: number) => `(${x},${y})`;

/**
 * Height of the coordinate text beside an origin mark, in output pixels. The
 * target and its plate are sized from it, so the whole mark is identical on
 * every screen of every raster, whatever the screen's size.
 */
export const ORIGIN_SIZE = 16;

/**
 * Mark a screen's origin in a raster: a target centered on the top-left
 * corner of the rectangle (x, y, w, h), of which the quarter inside the screen
 * shows, with the corner's raster coordinates beside it on a dark plate.
 *
 * The mark is one fixed size and never shrinks to suit a small screen: the
 * coordinates are dropped where they do not fit across, and the whole mark
 * where the screen is too small to carry it.
 *
 * Drawn in raster space, never rotated, because the coordinates always refer
 * to the top-left of the region as it sits in the raster. The caller clips to
 * the rectangle.
 */
export function drawOrigin(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, px: number, family: string): void {
  const size = ORIGIN_SIZE * px;
  if (size > Math.min(w, h) * 0.6) return; // too small to carry a mark
  const line = Math.max(1, px) * 2;
  const text = coordinateLabel(x, y);
  ctx.font = `700 ${size}px ${family}`;
  const textX = x + size * 1.45;
  const plateW = size * 1.45 + ctx.measureText(text).width + size * 0.5;
  const plateH = size * 1.6;
  const withText = plateW <= w;

  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  ctx.fillRect(x, y, withText ? plateW : size * 1.45, withText ? plateH : size * 1.45);

  ctx.strokeStyle = '#fff';
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.arc(x, y, size * 0.8, 0, Math.PI * 2);
  ctx.moveTo(x, y + line / 2);
  ctx.lineTo(x + size * 1.2, y + line / 2);
  ctx.moveTo(x + line / 2, y);
  ctx.lineTo(x + line / 2, y + size * 1.2);
  ctx.stroke();

  if (withText) {
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, textX, y + plateH / 2);
  }
}
