import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { removedTiles, withRemoved } from '../core/screen';
import type { LedScreen } from '../core/types';

interface Props {
  screen: LedScreen;
  onChange: (screen: LedScreen) => void;
}

/**
 * The wall drawn tile by tile, as the audience sees it. Click a tile to remove
 * or restore it, or drag out a rectangle of them; a drag is one undo step. With
 * the map focused, the arrow keys move a cursor and Space toggles the tile under it.
 */
export function TileMap({ screen, onChange }: Props) {
  const { cols, rows, tile } = screen;
  const total = cols * rows;
  const saved = useMemo(() => new Set(removedTiles(screen).map((t) => t.row * cols + t.col)), [screen, cols]);
  // Tiles removed while a drag is in progress; committed when the pointer lifts.
  const [draft, setDraft] = useState<Set<number> | null>(null);
  const [cursorAt, setCursor] = useState(0);
  const [focused, setFocused] = useState(false);
  // Whether the current drag removes tiles or restores them, and the tile it started on.
  const removing = useRef(true);
  const anchor = useRef(0);
  const gone = draft ?? saved;
  const cursor = Math.min(cursorAt, total - 1);

  const commit = (set: Set<number>) => {
    if (set.size === saved.size && [...set].every((i) => saved.has(i))) return;
    onChange(withRemoved(screen, [...set].map((i) => ({ col: i % cols, row: Math.floor(i / cols) }))));
  };
  /** The saved tiles with the rectangle between two tiles removed or restored. */
  const painted = (from: number, to: number) => {
    const next = new Set(saved);
    const [c0, c1] = [from % cols, to % cols].sort((a, b) => a - b);
    const [r0, r1] = [Math.floor(from / cols), Math.floor(to / cols)].sort((a, b) => a - b);
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        if (removing.current) next.add(r * cols + c);
        else next.delete(r * cols + c);
      }
    return next;
  };
  const tileAt = (e: PointerEvent) => {
    const v = document.elementFromPoint(e.clientX, e.clientY)?.getAttribute('data-tile');
    return v == null ? null : Number(v);
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    const i = tileAt(e);
    if (e.button !== 0 || i === null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    removing.current = !saved.has(i);
    anchor.current = i;
    setCursor(i);
    setDraft(painted(i, i));
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!draft) return;
    const i = tileAt(e);
    if (i !== null && i !== cursorAt) {
      setCursor(i);
      setDraft(painted(anchor.current, i));
    }
  };
  const onPointerUp = () => {
    if (!draft) return;
    commit(draft);
    setDraft(null);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const col = cursor % cols;
    const row = Math.floor(cursor / cols);
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const move = moves[e.key];
    if (move) {
      const c = Math.min(cols - 1, Math.max(0, col + move[0]));
      const r = Math.min(rows - 1, Math.max(0, row + move[1]));
      setCursor(r * cols + c);
    } else if (e.key === ' ' || e.key === 'Enter') {
      removing.current = !saved.has(cursor);
      commit(painted(cursor, cursor));
    } else return;
    e.preventDefault();
  };

  const cells = [];
  for (let i = 0; i < total; i++) {
    const off = gone.has(i);
    cells.push(
      <rect
        key={i}
        data-tile={i}
        x={(i % cols) * tile.mmW}
        y={Math.floor(i / cols) * tile.mmH}
        width={tile.mmW}
        height={tile.mmH}
        className={off ? 'tile off' : 'tile'}
        fill={off ? 'transparent' : screen.color}
      />,
    );
  }

  return (
    <div className="tile-map-wrap">
      <svg
        className="tile-map"
        viewBox={`0 0 ${cols * tile.mmW} ${rows * tile.mmH}`}
        style={{ aspectRatio: `${cols * tile.mmW} / ${rows * tile.mmH}` }}
        tabIndex={0}
        role="group"
        aria-label={`Tile map, ${cols} columns by ${rows} rows. Arrow keys move between tiles; Space removes or restores a tile.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDraft(null)}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        {cells}
        {focused && (
          <rect className="tile-cursor" x={(cursor % cols) * tile.mmW} y={Math.floor(cursor / cols) * tile.mmH} width={tile.mmW} height={tile.mmH} />
        )}
      </svg>
      <span className="tile-map-status">
        <span className="field-hint" aria-live="polite">
          {focused ? `Tile ${(cursor % cols) + 1},${Math.floor(cursor / cols) + 1} ${gone.has(cursor) ? 'removed' : 'in place'} · ` : ''}
          {gone.size === 0 ? 'No tiles removed' : `${gone.size} of ${total} tiles removed`}
        </span>
        {saved.size > 0 && (
          <button type="button" className="link" onClick={() => onChange(withRemoved(screen, []))}>
            Restore all
          </button>
        )}
      </span>
      <span className="field-hint">Click a tile, or drag out a rectangle, to remove or restore tiles. Removed tiles are cut out of this screen's patterns and mattes.</span>
    </div>
  );
}
