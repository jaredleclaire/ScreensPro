import { useMemo, useState } from 'react';
import {
  addScreens, applyPositions, arrangeRow, isTrimmed, newDesignRaster, outOfBoundsIds, overlappingIds, placeEntries,
  rasterSize, removeScreens, trimToContent, type Positions,
} from '../core/design';
import { nativeRes } from '../core/screen';
import type { DesignRaster } from '../core/types';
import { useStore } from '../state/store';
import { NumberInput } from '../ui/fields';
import { DesignCanvas } from './DesignCanvas';
import { DesignInspector } from './DesignInspector';
import { fmtRes } from './rows';

export function DesignView() {
  const { project, dispatch } = useStore();
  const [rasterId, setRasterId] = useState<string | null>(null);
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [gap, setGap] = useState(0);
  const [snap, setSnap] = useState(true);

  const raster = project.designRasters.find((r) => r.id === rasterId) ?? project.designRasters[0] ?? null;
  const rects = useMemo(() => (raster ? placeEntries(raster, project.screens) : []), [raster, project.screens]);
  const size = useMemo(() => (raster ? rasterSize(raster, rects) : { width: 1, height: 1 }), [raster, rects]);
  const overlaps = useMemo(() => overlappingIds(rects), [rects]);
  const outside = useMemo(() => outOfBoundsIds(rects, size), [rects, size]);
  const flagged = useMemo(() => new Set([...overlaps, ...outside]), [overlaps, outside]);

  const create = () => {
    const names = new Set(project.designRasters.map((r) => r.name));
    let name = 'Design';
    for (let n = 2; names.has(name); n++) name = `Design ${n}`;
    const next = addScreens(newDesignRaster(name, project.settings), project.screens, project.screens.map((s) => s.id), gap);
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
        <button type="button" className="primary" disabled={!project.screens.length} onClick={create}>
          Create design raster
        </button>
        {!project.screens.length && <p className="muted">Add screens on the Screens tab first.</p>}
        {project.screens.length > 0 && (
          <p className="muted">
            Starts with all {project.screens.length} screens in a row, each at its own scaling ({project.settings.density} px/{project.settings.unit} unless set otherwise).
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
          <button type="button" onClick={create} title="New design raster with every screen in a row">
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
          <span className="spacer" />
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
