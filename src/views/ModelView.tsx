import { useMemo, useRef, useState } from 'react';
import { projectView, sceneFor } from '../core/scene';
import { assignSurface, modelSurfaces, readModel, resolveSurfaces, screensOnModel, viewerSurfaces, type ResolvedSurface, type SurfaceSource, type UvFit } from '../core/surfaces';
import { MODEL_PATTERN_SIDE } from '../render/surfacePatterns';
import { useStore } from '../state/store';
import { SetModelControl } from './SetModelControl';
import { usePatternImages } from './usePatternImages';
import { ColorInput } from '../ui/fields';
import { DEFAULT_BACKGROUND, type ViewerHandle } from '../viewer/viewer.js';
import { Viewer3D } from './Viewer3D';

/** The docs page on naming and UV mapping a model's screen surfaces. */
const PREP_DOCS = 'https://screenspro.app/docs/outputs/preparing-a-set-model/';

const SOURCE_LABEL: Record<SurfaceSource, string> = {
  manual: 'Set by hand',
  authored: 'Set by hand',
  material: 'Material name',
  object: 'Object name',
  none: '',
};

const UV_LABEL: Record<UvFit, string> = {
  fill: 'Fills the image',
  partial: 'Covers part of the image',
  outside: 'Outside 0–1',
  none: 'No UVs',
};

const UV_HINT: Record<UvFit, string> = {
  fill: 'The UVs span the whole image, so the whole pattern shows.',
  partial: 'The UVs cover less than 90% of the image across or down, so only part of the pattern shows.',
  outside: 'The UVs reach outside the image, where the edge of the pattern is stretched.',
  none: 'The surface has no UVs, so no pattern can be put on it. It is shown as authored.',
};

type Filter = 'screens' | 'all';

/** The 3D tab: the set model, and which of its surfaces show which screen's test pattern. */
export function ModelView() {
  const { project, dispatch } = useStore();
  const { model, screens, camera, viewBackground } = project;
  // The color being picked, shown live before it is committed as one undo step.
  const [pickedBackground, setPickedBackground] = useState<string | null>(null);
  const viewer = useRef<ViewerHandle | null>(null);
  const read = readModel(model);
  const glb = read?.glb ?? null;

  const surfaces = useMemo(() => (glb ? modelSurfaces(glb) : []), [glb]);
  const resolved = useMemo(() => (model && glb ? resolveSurfaces(surfaces, screens, model) : []), [surfaces, screens, model, glb]);
  // What name matching alone would give, shown for surfaces set by hand.
  const automatic = useMemo(() => (model && glb ? resolveSurfaces(surfaces, screens, { matchNames: model.matchNames, surfaces: [] }) : []), [surfaces, screens, model, glb]);

  const onModel = useMemo(() => screensOnModel(resolved, screens), [resolved, screens]);
  const patterns = usePatternImages(project, onModel, MODEL_PATTERN_SIDE);
  const scene = sceneFor(model, { ...projectView(project), ...(pickedBackground ? { background: pickedBackground } : {}) });
  const setBackground = (color: string | null) => {
    setPickedBackground(null);
    dispatch({ type: 'setViewBackground', color: color === DEFAULT_BACKGROUND ? null : color });
  };
  const hasScene = !!scene;
  const useCurrentView = () => {
    const now = viewer.current?.getCamera();
    if (now) dispatch({ type: 'setCamera', camera: now });
  };
  const shown = useMemo(() => (scene ? { ...scene, surfaces: viewerSurfaces(resolved, patterns) } : null), [scene, resolved, patterns]);

  const [filter, setFilter] = useState<Filter>('screens');
  const [query, setQuery] = useState('');
  const assigned = resolved.filter((s) => s.screenId).length;
  const effective: Filter = assigned ? filter : 'all';
  const q = query.trim().toLowerCase();
  const rows = resolved
    .map((s, i) => ({ s, auto: automatic[i] }))
    .filter(({ s }) => (effective === 'all' || s.screenId) && (!q || s.object.toLowerCase().includes(q) || s.material.toLowerCase().includes(q)));

  const notOnModel = screens.filter((s) => !onModel.includes(s));
  const screenName = (id: string | null) => screens.find((s) => s.id === id)?.name ?? '';

  const assign = (s: ResolvedSurface, screenId: string | null | undefined) => {
    if (!model) return;
    const list = assignSurface(model.surfaces, s.object, s.material, screenId);
    const { surfaces: _old, ...rest } = model;
    dispatch({ type: 'setModel', model: list.length ? { ...rest, surfaces: list } : rest });
  };
  const setMatching = (on: boolean) => {
    if (!model) return;
    const { matchNames: _old, ...rest } = model;
    dispatch({ type: 'setModel', model: on ? rest : { ...rest, matchNames: false } });
  };

  return (
    <div className="design-view model-view">
      <aside className="side wider" aria-label="Set model">
        <div className="side-body">
          <SetModelControl />

          {model && glb && (
            <fieldset>
              <legend>Screens on the model</legend>
              <label className="check">
                <input type="checkbox" checked={model.matchNames !== false} onChange={(e) => setMatching(e.target.checked)} />
                Match surfaces to screens by name
              </label>
              <span className="field-hint">
                A surface whose material or object name matches a screen's name shows that screen's native test pattern, drawn with the switches set on the Patterns tab. Any surface can also be set by hand in the table.
              </span>
              <span>
                {onModel.length} of {screens.length} {screens.length === 1 ? 'screen is' : 'screens are'} on the model.
              </span>
              {notOnModel.length > 0 && (
                <span className="field-hint">
                  Not on the model: {notOnModel.map((s) => s.name).join(', ')}.
                </span>
              )}
              <a href={PREP_DOCS} target="_blank" rel="noopener noreferrer">
                How to name and UV map screen surfaces
              </a>
            </fieldset>
          )}

          {hasScene && (
            <fieldset>
              <legend>View</legend>
              <span className="field-hint">
                {camera ? 'Set by hand.' : 'Framed to fit the whole scene.'} The 3D view opens here and Reset comes back here. Spec sheets print the 3D view from it, and their HTML exports open at it.
              </span>
              <div className="block-add">
                <button type="button" onClick={useCurrentView}>
                  Use the current view
                </button>
                <button type="button" disabled={!camera} onClick={() => dispatch({ type: 'setCamera', camera: null })}>
                  Fit to scene
                </button>
              </div>
              <div className="view-background">
                <span>Background</span>
                <ColorInput value={viewBackground ?? DEFAULT_BACKGROUND} ariaLabel="3D view background color" onDraft={setPickedBackground} onCommit={setBackground} />
                <code>{(pickedBackground ?? viewBackground ?? DEFAULT_BACKGROUND).toLowerCase()}</code>
                <button type="button" disabled={!viewBackground} onClick={() => setBackground(null)}>
                  Default
                </button>
              </div>
              <span className="field-hint">Spec sheets and their HTML exports use the same background.</span>
            </fieldset>
          )}

          {!model && (
            <span className="field-hint">
              The set model is made in Blender or another 3D tool and imported here. Either texture its screens there, or name each screen surface after a screen and ScreensPro puts that screen's test pattern on it.{' '}
              <a href={PREP_DOCS} target="_blank" rel="noopener noreferrer">
                Preparing a set model
              </a>
            </span>
          )}
        </div>
      </aside>

      <div className="model-main">
        {read?.error ? (
          <p className="field-error" role="alert">
            The set model could not be read. {read.error}
          </p>
        ) : model && !model.data ? (
          <p className="empty">Loading the set model…</p>
        ) : shown ? (
          <>
            <Viewer3D scene={shown} className="viewer model-viewer" handle={viewer} />
            <p className="viewer-caption">
              Drag to orbit, shift-drag to pan, pinch or ctrl-scroll to zoom, double-click to reset. Framed as spec sheets show it.
            </p>
          </>
        ) : (
          <div className="empty-state">
            <h2>No set model</h2>
            <p>Import a .glb of the set to see it here, on spec sheets and in their HTML exports.</p>
          </div>
        )}

        {model && glb && (
          <section className="surfaces" aria-label="Surfaces">
            <div className="toolbar">
              <input className="search" type="search" placeholder="Filter by object or material" aria-label="Filter surfaces" value={query} onChange={(e) => setQuery(e.target.value)} />
              <div className="segmented" role="group" aria-label="Surfaces shown">
                <button type="button" aria-pressed={effective === 'screens'} disabled={!assigned} onClick={() => setFilter('screens')}>
                  Showing a screen ({assigned})
                </button>
                <button type="button" aria-pressed={effective === 'all'} onClick={() => setFilter('all')}>
                  All surfaces ({resolved.length})
                </button>
              </div>
            </div>
            <table className="grid">
              <thead>
                <tr>
                  <th className="plain">Object</th>
                  <th className="plain">Material</th>
                  <th className="plain">Shows</th>
                  <th className="plain">Matched by</th>
                  <th className="plain">UVs</th>
                  <th className="plain num">Triangles</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ s, auto }) => {
                  const manual = s.source === 'manual' || s.source === 'authored';
                  const value = !manual ? '' : s.screenId ?? 'authored';
                  const autoLabel = auto?.screenId ? screenName(auto.screenId) : 'no match';
                  const warn = !!s.screenId && s.uv !== 'fill';
                  return (
                    <tr key={`${s.object}\n${s.material}`} className="static">
                      <td className="name-cell" title={s.object}>
                        {s.object}
                      </td>
                      <td className="name-cell" title={s.material}>
                        {s.material}
                      </td>
                      <td className="cell-select">
                        <select aria-label={`What ${s.object} / ${s.material} shows`} value={value} onChange={(e) => assign(s, e.target.value === '' ? undefined : e.target.value === 'authored' ? null : e.target.value)}>
                          <option value="">Automatic: {autoLabel}</option>
                          <option value="authored">As authored</option>
                          <optgroup label="Screen test pattern">
                            {screens.map((sc) => (
                              <option key={sc.id} value={sc.id}>
                                {sc.name}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </td>
                      <td className="muted">{SOURCE_LABEL[s.source]}</td>
                      <td className={warn ? 'uv-warn' : 'muted'} title={UV_HINT[s.uv]}>
                        {UV_LABEL[s.uv]}
                      </td>
                      <td className="num">{s.triangles.toLocaleString()}</td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr className="static">
                    <td colSpan={6} className="muted">
                      No surfaces match the filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </div>
  );
}
