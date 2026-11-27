import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { snapMove, type Positions, type Rect } from '../core/design';
import type { Screen, Size } from '../core/types';
import { coordText, OriginMark } from './OriginMark';
import { TileGaps } from './TileGaps';

/** The set's front view, drawn behind the screens as a guide, in raster pixels. */
export interface Underlay {
  picture: { url: string; x: number; y: number; width: number; height: number } | null;
  /** Where each screen sits in the set, as an SVG polygon's points. */
  outlines: { id: string; color: string; points: string }[];
}

/** A screen on the canvas, in raster pixels. */
export interface CanvasRect extends Rect {
  id: string;
  screen: Screen;
  /** Drawn turned 90 degrees clockwise: the rectangle is already swapped, this turns the tile gaps. */
  rotated?: boolean;
}

interface Props {
  /** Changes when a different raster is shown, which re-fits the view. */
  fitKey: string;
  /** What the raster is, for screen readers: "Design raster", "Delivery raster". */
  label?: string;
  name: string;
  rects: CanvasRect[];
  size: Size;
  selection: ReadonlySet<string>;
  /** Screens with a layout problem (overlap or outside the raster). */
  flagged: ReadonlySet<string>;
  snap: boolean;
  /** Positions land on multiples of this many pixels. */
  grid?: number;
  /** A screen shown as selected without being selected, such as one hovered in a table. */
  highlight?: string | null;
  underlay?: Underlay | null;
  onSelect: (ids: Set<string>) => void;
  onMove: (positions: Positions) => void;
  onRemove: (ids: string[]) => void;
  /** R turns the selected screens 90 degrees. */
  onRotate?: (ids: string[]) => void;
}

interface View {
  k: number;
  tx: number;
  ty: number;
}

type Gesture =
  | { kind: 'pan'; x: number; y: number; view: View; moved: boolean }
  | { kind: 'move'; x: number; y: number; id: string; ids: Set<string>; shift: boolean; moved: boolean };

const MIN_ZOOM = 0.01;
const MAX_ZOOM = 32;
const SNAP_PX = 8;
const DRAG_SLOP = 3;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function DesignCanvas({ fitKey, label = 'Design raster', name, rects, size, selection, flagged, snap, grid = 1, highlight, underlay, onSelect, onMove, onRemove, onRotate }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const fitted = useRef<string | null>(null);
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 });
  const [draft, setDraft] = useState<Positions | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    if (!box.width || !box.height) return;
    const k = clamp(Math.min((box.width - 64) / size.width, (box.height - 96) / size.height), MIN_ZOOM, MAX_ZOOM);
    setView({ k, tx: (box.width - size.width * k) / 2, ty: (box.height - size.height * k) / 2 });
  }, [box, size.width, size.height]);

  // Fit once per raster, as soon as the viewport has been measured.
  useEffect(() => {
    if (box.width && fitted.current !== fitKey) {
      fitted.current = fitKey;
      fit();
    }
  }, [fitKey, box.width, fit]);

  const zoomAt = (px: number, py: number, factor: number) =>
    setView((v) => {
      const k = clamp(v.k * factor, MIN_ZOOM, MAX_ZOOM);
      const f = k / v.k;
      return { k, tx: px - (px - v.tx) * f, ty: py - (py - v.ty) * f };
    });

  // Wheel pans; Ctrl/Cmd-wheel (and trackpad pinch) zooms around the pointer.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01));
      else setView((v) => ({ ...v, tx: v.tx - e.deltaX, ty: v.ty - e.deltaY }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    wrap.current?.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = e.button === 0 ? (e.target as Element).closest('[data-id]')?.getAttribute('data-id') : null;
    if (!id) {
      gesture.current = { kind: 'pan', x: e.clientX, y: e.clientY, view, moved: false };
      return;
    }
    let ids = new Set(selection);
    if (e.shiftKey) {
      if (!ids.delete(id)) ids.add(id);
    } else if (!ids.has(id)) ids = new Set([id]);
    onSelect(ids);
    gesture.current = ids.has(id) ? { kind: 'move', x: e.clientX, y: e.clientY, id, ids, shift: e.shiftKey, moved: false } : null;
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (!g) return;
    const px = e.clientX - g.x;
    const py = e.clientY - g.y;
    if (!g.moved && Math.hypot(px, py) < DRAG_SLOP) return;
    g.moved = true;
    if (g.kind === 'pan') {
      setView({ ...g.view, tx: g.view.tx + px, ty: g.view.ty + py });
      return;
    }
    const moving = rects.filter((r) => g.ids.has(r.id));
    const others = rects.filter((r) => !g.ids.has(r.id));
    let dx = px / view.k;
    let dy = py / view.k;
    let guideX: number | null = null;
    let guideY: number | null = null;
    if (snap && !e.altKey) {
      ({ dx, dy, guideX, guideY } = snapMove(moving, others, dx, dy, SNAP_PX / view.k, size));
    }
    if (grid > 1) {
      // The dragged screen lands on the grid; the rest of the selection keeps its offsets.
      const anchor = rects.find((r) => r.id === g.id)!;
      const gx = Math.round((anchor.x + dx) / grid) * grid - anchor.x;
      const gy = Math.round((anchor.y + dy) / grid) * grid - anchor.y;
      if (Math.abs(gx - dx) > 0.5) guideX = null;
      if (Math.abs(gy - dy) > 0.5) guideY = null;
      dx = gx;
      dy = gy;
    }
    // Whole pixels, and never past the raster origin.
    dx = Math.max(Math.round(dx), -Math.min(...moving.map((r) => r.x)));
    dy = Math.max(Math.round(dy), -Math.min(...moving.map((r) => r.y)));
    setDraft(new Map(moving.map((r) => [r.id, { x: r.x + dx, y: r.y + dy }])));
    setGuides({ x: guideX, y: guideY });
  };

  const onPointerUp = () => {
    const g = gesture.current;
    gesture.current = null;
    if (g?.kind === 'pan' && !g.moved) onSelect(new Set());
    if (g?.kind === 'move' && g.moved && draft) onMove(draft);
    // A plain click on one of several selected screens narrows the selection to it.
    if (g?.kind === 'move' && !g.moved && !g.shift && g.ids.size > 1) onSelect(new Set([g.id]));
    setDraft(null);
    setGuides({ x: null, y: null });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = grid * (e.shiftKey ? 10 : 1);
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const selected = rects.filter((r) => selection.has(r.id));
    if (e.key in arrows && selected.length) {
      e.preventDefault();
      const dx = Math.max(arrows[e.key][0], -Math.min(...selected.map((r) => r.x)));
      const dy = Math.max(arrows[e.key][1], -Math.min(...selected.map((r) => r.y)));
      if (dx || dy) onMove(new Map(selected.map((r) => [r.id, { x: r.x + dx, y: r.y + dy }])));
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length) {
      e.preventDefault();
      onRemove(selected.map((r) => r.id));
    } else if (onRotate && e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && selected.length) {
      e.preventDefault();
      onRotate(selected.map((r) => r.id));
    } else if (e.key === 'Escape') {
      onSelect(new Set());
    } else if (e.key.toLowerCase() === 'a' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onSelect(new Set(rects.map((r) => r.id)));
    }
  };

  const { k, tx, ty } = view;
  const font = 12 / k;
  const pad = 6 / k;

  return (
    <div className="canvas" ref={wrap} tabIndex={0} onKeyDown={onKeyDown} aria-label={`${label} ${name}`}>
      <svg width="100%" height="100%" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <g transform={`translate(${tx} ${ty}) scale(${k})`}>
          <rect className="raster-bg" width={size.width} height={size.height} vectorEffect="non-scaling-stroke" />
          {underlay && (
            <g className="front-underlay" aria-hidden="true">
              {underlay.picture && <image href={underlay.picture.url} x={underlay.picture.x} y={underlay.picture.y} width={underlay.picture.width} height={underlay.picture.height} preserveAspectRatio="none" />}
              {underlay.outlines.map((o) => (
                <polygon key={o.id} points={o.points} stroke={o.color} vectorEffect="non-scaling-stroke" />
              ))}
            </g>
          )}
          {rects.map((r) => {
            const p = draft?.get(r.id) ?? r;
            const selected = selection.has(r.id) || r.id === highlight;
            const w = r.width * k;
            const h = r.height * k;
            const chars = Math.floor((w - 12) / 6.6);
            const clip = (s: string) => (s.length <= chars ? s : chars > 3 ? `${s.slice(0, chars - 1)}…` : '');
            // Top-left position, on its own line when there is room, otherwise after the name.
            const coord = coordText(p.x, p.y);
            const title = `${r.rotated ? '↻ ' : ''}${r.screen.name}`;
            const inline = h < 58 && `${title}  ${coord}`.length <= chars;
            return (
              <g key={r.id} data-id={r.id} className={`entry${selected ? ' selected' : ''}${flagged.has(r.id) ? ' flagged' : ''}`}>
                <rect x={p.x} y={p.y} width={r.width} height={r.height} fill={r.screen.color} fillOpacity={0.3} stroke={r.screen.color} vectorEffect="non-scaling-stroke" />
                <TileGaps screen={r.screen} rect={{ x: p.x, y: p.y, width: r.width, height: r.height }} rotated={r.rotated} fill="var(--surface)" />
                {h >= 22 && (
                  <text x={p.x + pad} y={p.y + pad + font * 0.85} fontSize={font} className="entry-name">
                    {inline ? `${title}  ${coord}` : clip(title)}
                  </text>
                )}
                {h >= 40 && (
                  <text x={p.x + pad} y={p.y + pad + font * 2.15} fontSize={font} className="entry-size">
                    {clip(`${r.width} × ${r.height}`)}
                  </text>
                )}
                {h >= 58 && (
                  <text x={p.x + pad} y={p.y + pad + font * 3.45} fontSize={font} className="entry-size">
                    {clip(coord)}
                  </text>
                )}
                {w >= 10 && h >= 10 && <OriginMark x={p.x} y={p.y} k={k} />}
              </g>
            );
          })}
          {guides.x !== null && <line className="guide" x1={guides.x} x2={guides.x} y1={-1e5} y2={1e5} vectorEffect="non-scaling-stroke" />}
          {guides.y !== null && <line className="guide" y1={guides.y} y2={guides.y} x1={-1e5} x2={1e5} vectorEffect="non-scaling-stroke" />}
        </g>
        <text className="raster-caption" x={tx} y={ty - 8}>
          {name} · {size.width} × {size.height}
        </text>
      </svg>
      <div className="zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" onClick={() => zoomAt(box.width / 2, box.height / 2, 1 / 1.4)}>
          −
        </button>
        <button type="button" title="Actual pixels" onClick={() => zoomAt(box.width / 2, box.height / 2, 1 / k)}>
          {k >= 0.1 ? Math.round(k * 100) : (k * 100).toFixed(1)}%
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => zoomAt(box.width / 2, box.height / 2, 1.4)}>
          +
        </button>
        <button type="button" onClick={fit}>
          Fit
        </button>
      </div>
      <p className="canvas-hint">Drag to move · Shift-click adds to selection · Arrows nudge{onRotate ? ' · R rotates' : ''} · Ctrl/⌘-scroll zooms · Alt disables snapping</p>
    </div>
  );
}
