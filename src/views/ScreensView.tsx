import { useMemo, useState } from 'react';
import { newScreen } from '../core/project';
import { KIND_LABEL } from '../core/screen';
import type { ScreenKind } from '../core/types';
import { useStore } from '../state/store';
import { ScreenGallery } from './ScreenGallery';
import { ScreenGrid } from './ScreenGrid';
import { ScreenInspector } from './ScreenInspector';
import { buildRow, fmtInt, fmtMegapixels, matchesQuery, sectionRows, sortRows, type GroupBy, type SortKey } from './rows';

const KINDS: ScreenKind[] = ['led', 'projection', 'monitor'];

export function ScreensView() {
  const { project, dispatch } = useStore();
  const [view, setView] = useState<'grid' | 'gallery'>('grid');
  const [query, setQuery] = useState('');
  const [hidden, setHidden] = useState<ReadonlySet<ScreenKind>>(new Set());
  const [groupBy, setGroupBy] = useState<GroupBy>('none');
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = useMemo(() => project.screens.map((s) => buildRow(s, project.settings)), [project.screens, project.settings]);
  const visible = useMemo(
    () => sortRows(rows.filter((r) => !hidden.has(r.screen.kind) && matchesQuery(r, query)), sortKey, sortDir),
    [rows, hidden, query, sortKey, sortDir],
  );
  const sections = useMemo(() => sectionRows(visible, groupBy), [visible, groupBy]);
  const selected = rows.find((r) => r.screen.id === selectedId) ?? null;

  const onSort = (key: SortKey) => {
    if (key !== sortKey) {
      setSortKey(key);
      setSortDir(1);
    } else if (sortDir === 1) setSortDir(-1);
    else setSortKey(null); // third click returns to project order
  };

  const toggleKind = (kind: ScreenKind) => {
    const next = new Set(hidden);
    if (!next.delete(kind)) next.add(kind);
    setHidden(next);
  };

  const add = (kind: ScreenKind) => {
    const screen = newScreen(kind, project.screens);
    dispatch({ type: 'addScreen', screen });
    setSelectedId(screen.id);
    // Make sure the new screen is not filtered out of sight.
    setQuery('');
    if (hidden.has(kind)) toggleKind(kind);
  };

  const nativeTotal = visible.reduce((n, r) => n + r.pixels, 0);
  const designTotal = visible.reduce((n, r) => n + r.design.width * r.design.height, 0);
  const filtered = visible.length !== rows.length;

  return (
    <div className="screens-view">
      <div className="screens-main">
        <div className="toolbar">
          <input
            type="search"
            className="search"
            placeholder="Filter by name, type, tag or resolution"
            aria-label="Filter screens"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="chips" role="group" aria-label="Screen types shown">
            {KINDS.map((k) => (
              <button key={k} type="button" className="chip" aria-pressed={!hidden.has(k)} onClick={() => toggleKind(k)}>
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
          <label className="inline">
            Group
            <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
              <option value="none">None</option>
              <option value="kind">Type</option>
              <option value="tag">Tag</option>
            </select>
          </label>
          <div className="segmented" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>
              Grid
            </button>
            <button type="button" aria-pressed={view === 'gallery'} onClick={() => setView('gallery')}>
              Gallery
            </button>
          </div>
          <span className="spacer" />
          <span className="add-label">Add</span>
          {KINDS.map((k) => (
            <button key={k} type="button" onClick={() => add(k)}>
              + {KIND_LABEL[k]}
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className="empty">No screens yet. Add an LED wall, projection surface or monitor to start.</p>
        ) : visible.length === 0 ? (
          <p className="empty">
            No screens match the current filter.{' '}
            <button type="button" className="link" onClick={() => { setQuery(''); setHidden(new Set()); }}>
              Clear filter
            </button>
          </p>
        ) : view === 'grid' ? (
          <ScreenGrid sections={sections} unit={project.settings.displayUnit} selectedId={selectedId} onSelect={setSelectedId} sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
        ) : (
          <ScreenGallery sections={sections} unit={project.settings.displayUnit} selectedId={selectedId} onSelect={setSelectedId} />
        )}

        <footer className="summary">
          <span>
            {filtered ? `${visible.length} of ${rows.length}` : rows.length} {rows.length === 1 ? 'screen' : 'screens'}
          </span>
          <span title={`${fmtInt(nativeTotal)} pixels`}>Native {fmtMegapixels(nativeTotal)}</span>
          <span title={`${fmtInt(designTotal)} pixels`}>
            Design {fmtMegapixels(designTotal)} at {project.settings.density} px/{project.settings.unit}
          </span>
        </footer>
      </div>

      {selected && <ScreenInspector key={selected.screen.id} row={selected} onSelect={setSelectedId} />}
    </div>
  );
}
