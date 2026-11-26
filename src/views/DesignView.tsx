import { useMemo, useState } from 'react';
import {
  addScreens, applyPositions, arrangeRow, isTrimmed, newDesignRaster, outOfBoundsIds, overlappingIds, placeEntries,
  rasterSize, removeScreens, trimToContent, type Positions,
} from '../core/design';
import { frontScreens, frontToRaster, guessFrontOrigin, layoutFromFront, pxPerMm } from '../core/frontView';
import { nativeRes } from '../core/screen';
import type { DesignRaster } from '../core/types';
import { useStore } from '../state/store';
import { NumberInput } from '../ui/fields';
import { DesignCanvas, type Underlay } from './DesignCanvas';
import { DesignInspector } from './DesignInspector';
import { fmtRes } from './rows';
import { useFrontPicture } from './useFrontPicture';

export function DesignView() {
  const { project, dispatch } = useStore();
  const [rasterId, setRasterId] = useState<string | null>(null);
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [gap, setGap] = useState(0);
  const [snap, setSnap] = useState(true);
  const [showFront, setShowFront] = useState(false);
  /** What the last layout from the set did, until the raster changes. */
  const [note, setNote] = useState<{ rasterId: string; text: string } | null>(null);

  const raster = project.designRasters.find((r) => r.id === rasterId) ?? project.designRasters[0] ?? null;
  const rects = useMemo(() => (raster ? placeEntries(raster, project.screens) : []), [raster, project.screens]);
  const size = useMemo(() => (raster ? rasterSize(raster, rects) : { width: 1, height: 1 }), [raster, rects]);
  const overlaps = useMemo(() => overlappingIds(rects), [rects]);
  const outside = useMemo(() => outOfBoundsIds(rects, size), [rects, size]);
  const flagged = useMemo(() => new Set([...overlaps, ...outside]), [overlaps, outside]);
  const front = useMemo(() => frontScreens(project.screens, project.model), [project.screens, project.model]);
  const picture = useFrontPicture(project.model, project.screens, showFront);
  const frontExtent = picture ? { left: picture.left, top: picture.top } : undefined;
  const origin = raster && showFront ? (raster.front ?? guessFrontOrigin(raster, rects, front, frontExtent)) : null;
  const underlay = useMemo((): Underlay | null => {
    if (!raster || !origin) return null;
    const k = pxPerMm(raster);
    const at = (x: number, y: number) => frontToRaster(raster, origin, x, y);
    const corner = picture && at(picture.left, picture.top);
    return {
      picture: picture && corner ? { url: picture.url, x: corner.x, y: corner.y, width: picture.width * k, height: picture.height * k } : null,
      outlines: rects.flatMap((r) => {
        const f = front.get(r.id);
        return f ? [{ id: r.id, color: r.screen.color, points: f.outline.map(([x, y]) => { const p = at(x, y); return `${p.x},${p.y}`; }).join(' ') }] : [];
      }),
    };
  }, [raster, origin?.x, origin?.y, picture, rects, front]);

  /** Lay `next` out from the set and say what happened. */
  const fromSet = (next: DesignRaster): DesignRaster => {
    const out = layoutFromFront(next, project.screens, front, gap);
    const by = new Set(out.placed.map((id) => front.get(id)!.from));
    const source = by.size === 2 ? 'the set model and screen positions' : by.has('model') ? 'the set model' : 'screen positions';
    const text = `${out.placed.length} ${out.placed.length === 1 ? 'screen' : 'screens'} placed from ${source}` +
      (out.unplaced.length ? ` · ${out.unplaced.length} with no place in the set put underneath` : '');
    setNote({ rasterId: next.id, text });
    return out.raster;
  };
  const anyInSet = project.screens.some((s) => front.has(s.id));

  const create = (laidOutFromSet = false) => {
    const names = new Set(project.designRasters.map((r) => r.name));
    let name = 'Design';
    for (let n = 2; names.has(name); n++) name = `Design ${n}`;
    const row = addScreens(newDesignRaster(name, project.settings), project.screens, project.screens.map((s) => s.id), gap);
    const next = laidOutFromSet ? fromSet(row) : row;
    dispatch({ type: 'addRaster', raster: next });
    setRasterId(next.id);
    setSelection(new Set());
  };

  if (!raster) {
    return (
      <div className="empty-state">
        <h2>No design rasters yet</h2>
        <p>
          A design raster lays your screens out at their design resolutions. At a common pixel density each one takes up the right share of the canvas whatever its real pitch.
        </p>
        <div className="button-row">
          <button type="button" className="primary" disabled={!project.screens.length} onClick={() => create()}>
            Create design raster
          </button>
          {anyInSet && (
            <button type="button" onClick={() => create(true)} title="Place each screen where it sits in a front view of the set">
              Create from set front view
            </button>
          )}
        </div>
        {!project.screens.length && <p className="muted">Add screens on the Screens tab first.</p>}
        {project.screens.length > 0 && (
          <p className="muted">
            Starts with all {project.screens.length} screens {anyInSet ? 'in a row, or where they sit in a front view of the set,' : 'in a row,'} each at its own scaling ({project.settings.density} px/{project.settings.unit} unless set otherwise).
          </p>
        )}
      </div>
    );
  }

  const setRaster = (next: DesignRaster) => dispatch({ type: 'replaceRaster', raster: next });
  const move = (positions: Positions) => setRaster(applyPositions(raster, positions));
  const placedIds = new Set(rects.map((r) => r.id));
  const missing = project.screens.filter((s) => !placedIds.has(s.id));

  const toggle = (id: string) => {
    if (placedIds.has(id)) {
      setRaster(removeScreens(raster, [id]));
      setSelection(new Set([...selection].filter((x) => x !== id)));
    } else {
      setRaster(addScreens(raster, project.screens, [id], gap));
      setSelection(new Set([id]));
    }
  };

  const issues: string[] = [];
  if (overlaps.size) issues.push(`${overlaps.size} screens overlap`);
  if (outside.size) issues.push(`${outside.size} ${outside.size === 1 ? 'screen extends' : 'screens extend'} outside the raster`);

  return (
    <div className="design-view">
      <aside className="side" aria-label="Rasters and screens">
        <div className="side-head">
          <select aria-label="Design raster" value={raster.id} onChange={(e) => { setRasterId(e.target.value); setSelection(new Set()); }}>
            {project.designRasters.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => create()} title="New design raster with every screen in a row">
            New
          </button>
        </div>
        <div className="side-title">
          <span>Screens in this raster</span>
          {missing.length > 0 && (
            <button type="button" className="link" onClick={() => setRaster(addScreens(raster, project.screens, missing.map((s) => s.id), gap))}>
              Add all
            </button>
          )}
        </div>
        <ul className="side-list">
          {project.screens.map((s) => {
            const placed = rects.find((r) => r.id === s.id);
            return (
              <li key={s.id} className={selection.has(s.id) ? 'selected' : undefined}>
                <input type="checkbox" checked={!!placed} aria-label={`${s.name} in raster`} onChange={() => toggle(s.id)} />
                <button type="button" className="side-item" disabled={!placed} onClick={() => setSelection(new Set([s.id]))}>
                  <span className="swatch" style={{ background: s.color }} />
                  <span className="side-name">{s.name}</span>
                  <span className="muted">{placed ? `${placed.width} × ${placed.height}` : fmtRes(nativeRes(s))}</span>
                  {flagged.has(s.id) && (
                    <span className="warn" title={overlaps.has(s.id) ? 'Overlaps another screen' : 'Outside the raster'}>
                      ⚠
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="design-main">
        <div className="toolbar">
          <button
            type="button"
            title="Lay every screen out left to right in list order"
            onClick={() => {
              const order = project.screens.flatMap((s) => rects.filter((r) => r.id === s.id));
              setRaster(applyPositions(raster, arrangeRow(order, gap)));
            }}
          >
            Arrange all in a row
          </button>
          <button
            type="button"
            disabled={!rects.some((r) => front.has(r.id))}
            title={
              rects.some((r) => front.has(r.id))
                ? 'Place each screen where it sits in a front view of the set (the 3D model, or the screens’ own positions), at this raster’s density'
                : 'No screen in this raster has a place in the set. Import a set model on the 3D tab, or give screens a position on the Screens tab.'
            }
            onClick={() => setRaster(fromSet(raster))}
          >
            Lay out from set
          </button>
          <button
            type="button"
            title="Resize the raster to the outline of the screens, keeping their layout"
            disabled={isTrimmed(raster, rects)}
            onClick={() => setRaster(trimToContent(raster, rects))}
          >
            Trim raster to screens
          </button>
          <label className="inline" title="Space left between screens when adding or arranging">
            Gap
            <NumberInput className="short" ariaLabel="Gap in pixels" value={gap} integer min={0} onCommit={setGap} />
            px
          </label>
          <label className="inline">
            <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
            Snap to edges and centers
          </label>
          <label className="inline" title={anyInSet ? 'Draw the set’s front view behind the screens, at this raster’s density, to line them up by hand' : 'Nothing in the set to show: import a set model on the 3D tab, or give screens a position'}>
            <input
              type="checkbox"
              checked={showFront && anyInSet}
              disabled={!anyInSet}
              onChange={(e) => {
                setShowFront(e.target.checked);
                // Pin the front view where it lines up now, so it holds still while screens are moved.
                const guess = e.target.checked && !raster.front && guessFrontOrigin(raster, rects, front, frontExtent);
                if (guess) setRaster({ ...raster, front: guess });
              }}
            />
            Show set front view
          </label>
          {showFront && anyInSet && (
            <button
              type="button"
              className="link"
              title="Move the front view to line up with the screens as they are laid out now"
              onClick={() => {
                const guess = guessFrontOrigin(raster, rects, front, frontExtent);
                if (guess) setRaster({ ...raster, front: guess });
              }}
            >
              Line up
            </button>
          )}
          <span className="spacer" />
          {note?.rasterId === raster.id && <span className="muted">{note.text}</span>}
          {issues.length > 0 ? <span className="warn-text">⚠ {issues.join(' · ')}</span> : <span className="muted">No layout problems</span>}
        </div>
        <DesignCanvas
          fitKey={raster.id}
          name={raster.name}
          rects={rects}
          size={size}
          selection={selection}
          flagged={flagged}
          snap={snap}
          underlay={underlay}
          onSelect={setSelection}
          onMove={move}
          onRemove={(ids) => {
            setRaster(removeScreens(raster, ids));
            setSelection(new Set());
          }}
        />
      </div>

      <DesignInspector
        raster={raster}
        rects={rects}
        size={size}
        selection={selection}
        issues={issues}
        gap={gap}
        setRaster={setRaster}
        onSelect={setSelection}
        onDelete={() => {
          dispatch({ type: 'deleteRaster', id: raster.id });
          setRasterId(null);
          setSelection(new Set());
        }}
      />
    </div>
  );
}
