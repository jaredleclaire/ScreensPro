import { alignRects, applyPositions, arrangeRow, coverage, removeScreens, type AlignEdge, type Placed } from '../core/design';
import { nativeRes, sizeMm } from '../core/screen';
import type { DesignRaster, ScaleSpec, Size } from '../core/types';
import { MM_PER_UNIT, UNITS, type Unit } from '../core/units';
import { Field, NumberInput, TextInput } from '../ui/fields';
import { fmtInt, fmtPercent, fmtRes } from './rows';

interface Props {
  raster: DesignRaster;
  rects: Placed[];
  size: Size;
  selection: ReadonlySet<string>;
  issues: string[];
  gap: number;
  setRaster: (raster: DesignRaster) => void;
  onSelect: (ids: Set<string>) => void;
  onDelete: () => void;
}

export function DesignInspector(props: Props) {
  const selected = props.rects.filter((r) => props.selection.has(r.id));
  return (
    <aside className="inspector" aria-label="Design details">
      {selected.length === 0 ? <RasterPanel {...props} /> : selected.length === 1 ? <EntryPanel {...props} rect={selected[0]} /> : <MultiPanel {...props} selected={selected} />}
    </aside>
  );
}

// ---------------------------------------------------------------- raster

function RasterPanel({ raster, rects, size, issues, setRaster, onDelete }: Props) {
  const patch = (p: Partial<DesignRaster>) => setRaster({ ...raster, ...p });
  return (
    <>
      <header className="inspector-head">
        <TextInput className="title-input" ariaLabel="Raster name" value={raster.name} onCommit={(name) => patch({ name })} />
      </header>
      {issues.length > 0 && (
        <ul className="issues">
          {issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
      <div className="inspector-body">
        <dl className="facts">
          <dt>Size</dt>
          <dd>
            {fmtRes(size)} <span className="muted">· {fmtInt(size.width * size.height)} px</span>
          </dd>
          <dt>Screens</dt>
          <dd>{rects.length}</dd>
          <dt>Coverage</dt>
          <dd>{fmtPercent(coverage(rects, size))}</dd>
        </dl>

        <fieldset>
          <legend>Pixel density</legend>
          <div className="pair">
            <Field label="Pixels per unit">
              <NumberInput value={raster.density} min={0.001} onCommit={(density) => patch({ density })} />
            </Field>
            <Field label="Unit">
              <UnitSelect value={raster.unit} onChange={(unit) => patch({ unit })} />
            </Field>
          </div>
          <label className="check">
            <input type="checkbox" checked={raster.roundToEven} onChange={(e) => patch({ roundToEven: e.target.checked })} />
            Round to even pixels
          </label>
          <span className="field-hint">Applies to every screen that does not override its scaling. Positions are not changed.</span>
        </fieldset>

        <fieldset>
          <legend>Raster size</legend>
          <label className="check">
            <input type="checkbox" checked={raster.size === null} onChange={(e) => patch({ size: e.target.checked ? null : size })} />
            Fit to content
          </label>
          {raster.size && (
            <div className="pair">
              <Field label="Width">
                <NumberInput value={raster.size.width} integer min={1} onCommit={(width) => patch({ size: { ...raster.size!, width } })} />
              </Field>
              <Field label="Height">
                <NumberInput value={raster.size.height} integer min={1} onCommit={(height) => patch({ size: { ...raster.size!, height } })} />
              </Field>
            </div>
          )}
        </fieldset>
        <p className="field-hint">Select a screen on the canvas to edit its position and scaling.</p>
      </div>
      <footer className="inspector-foot">
        <span />
        <button type="button" className="danger" onClick={onDelete}>
          Delete raster
        </button>
      </footer>
    </>
  );
}

// ---------------------------------------------------------------- one screen

type ModeChoice = 'inherit' | 'native' | 'density' | 'manual' | 'factor';

const choiceOf = (scale: ScaleSpec | undefined): ModeChoice =>
  !scale || (scale.mode === 'density' && scale.density === undefined) ? 'inherit' : scale.mode;

function EntryPanel({ raster, rect, setRaster, onSelect }: Props & { rect: Placed }) {
  const { entry, screen } = rect;
  const scale = entry.scale;
  const choice = choiceOf(scale);
  const native = nativeRes(screen);

  const patchEntry = (p: { x?: number; y?: number; scale?: ScaleSpec | undefined }) =>
    setRaster({
      ...raster,
      entries: raster.entries.map((e) => {
        if (e.screenId !== entry.screenId) return e;
        const next = { ...e, ...p };
        if ('scale' in p && p.scale === undefined) delete next.scale;
        return next;
      }),
    });

  const setChoice = (c: ModeChoice) => {
    const keep = scale && scale.mode !== 'native' && scale.preserveAspect ? { preserveAspect: true } : {};
    if (c === 'inherit') patchEntry({ scale: keep.preserveAspect ? { mode: 'density', ...keep } : undefined });
    if (c === 'native') patchEntry({ scale: { mode: 'native' } });
    if (c === 'density') patchEntry({ scale: { mode: 'density', density: raster.density, unit: raster.unit, ...keep } });
    if (c === 'manual') patchEntry({ scale: { mode: 'manual', width: rect.width, height: rect.height, ...keep } });
    if (c === 'factor') patchEntry({ scale: { mode: 'factor', factor: Number((rect.width / native.width).toFixed(4)), ...keep } });
  };

  // Options shared by every mode except native. "inherit" is stored as a density spec with no density.
  const opts = scale && scale.mode !== 'native' ? scale : null;
  const setOpt = (p: { roundToEven?: boolean; preserveAspect?: boolean }) =>
    patchEntry({ scale: { ...(opts ?? { mode: 'density' as const }), ...p } });

  const ppi = rect.width / (sizeMm(screen).width / MM_PER_UNIT.in);

  return (
    <>
      <header className="inspector-head">
        <span className="swatch large" style={{ background: screen.color }} />
        <strong className="head-title">{screen.name}</strong>
        <button type="button" className="icon-btn" aria-label="Deselect" onClick={() => onSelect(new Set())}>
          ✕
        </button>
      </header>
      <div className="inspector-body">
        <dl className="facts">
          <dt>Design</dt>
          <dd>
            {rect.width} × {rect.height} <span className="muted">· {fmtPercent(rect.width / native.width)} of native</span>
          </dd>
          <dt>Native</dt>
          <dd>{fmtRes(native)}</dd>
          <dt>Density</dt>
          <dd>{ppi.toFixed(2)} px/in in this raster</dd>
        </dl>

        <fieldset>
          <legend>Position</legend>
          <div className="pair">
            <Field label="X">
              <NumberInput value={entry.x} integer min={0} onCommit={(x) => patchEntry({ x })} />
            </Field>
            <Field label="Y">
              <NumberInput value={entry.y} integer min={0} onCommit={(y) => patchEntry({ y })} />
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend>Scaling</legend>
          <Field label="Mode">
            <select value={choice} onChange={(e) => setChoice(e.target.value as ModeChoice)}>
              <option value="inherit">
                Raster density ({raster.density} px/{raster.unit})
              </option>
              <option value="density">Custom density</option>
              <option value="native">Native (bypass)</option>
              <option value="manual">Manual</option>
              <option value="factor">Factor</option>
            </select>
          </Field>

          {scale?.mode === 'density' && choice === 'density' && (
            <div className="pair">
              <Field label="Pixels per unit">
                <NumberInput value={scale.density ?? raster.density} min={0.001} onCommit={(density) => patchEntry({ scale: { ...scale, density } })} />
              </Field>
              <Field label="Unit">
                <UnitSelect value={scale.unit ?? raster.unit} onChange={(unit) => patchEntry({ scale: { ...scale, unit } })} />
              </Field>
            </div>
          )}
          {scale?.mode === 'manual' && (
            <div className="pair">
              <Field label="Width">
                <NumberInput value={scale.width} integer min={1} onCommit={(width) => patchEntry({ scale: { ...scale, width } })} />
              </Field>
              <Field label="Height" hint={scale.preserveAspect ? 'Set by the aspect lock' : undefined}>
                {scale.preserveAspect ? (
                  <input value={rect.height} disabled aria-label="Height" />
                ) : (
                  <NumberInput value={scale.height} integer min={1} onCommit={(height) => patchEntry({ scale: { ...scale, height } })} />
                )}
              </Field>
            </div>
          )}
          {scale?.mode === 'factor' && (
            <Field label="Factor" hint="Multiplies the native resolution.">
              <NumberInput value={scale.factor} min={0.0001} onCommit={(factor) => patchEntry({ scale: { ...scale, factor } })} />
            </Field>
          )}

          {choice !== 'native' && (
            <>
              <label className="check">
                <input type="checkbox" checked={opts?.preserveAspect ?? false} onChange={(e) => setOpt({ preserveAspect: e.target.checked })} />
                Lock to native aspect ratio
              </label>
              {choice !== 'inherit' && (
                <label className="check">
                  <input type="checkbox" checked={opts?.roundToEven ?? raster.roundToEven} onChange={(e) => setOpt({ roundToEven: e.target.checked })} />
                  Round to even pixels
                </label>
              )}
            </>
          )}
        </fieldset>
      </div>
      <footer className="inspector-foot">
        <span />
        <button
          type="button"
          className="danger"
          onClick={() => {
            setRaster(removeScreens(raster, [entry.screenId]));
            onSelect(new Set());
          }}
        >
          Remove from raster
        </button>
      </footer>
    </>
  );
}

// ---------------------------------------------------------------- several screens

const ALIGN: { edge: AlignEdge; label: string }[] = [
  { edge: 'left', label: 'Left' },
  { edge: 'hcenter', label: 'Centre' },
  { edge: 'right', label: 'Right' },
  { edge: 'top', label: 'Top' },
  { edge: 'vcenter', label: 'Middle' },
  { edge: 'bottom', label: 'Bottom' },
];

function MultiPanel({ raster, selected, gap, setRaster, onSelect }: Props & { selected: Placed[] }) {
  const row = () => {
    const ordered = [...selected].sort((a, b) => a.x - b.x || a.y - b.y);
    const origin = { x: Math.min(...selected.map((r) => r.x)), y: Math.min(...selected.map((r) => r.y)) };
    setRaster(applyPositions(raster, arrangeRow(ordered, gap, origin)));
  };
  return (
    <>
      <header className="inspector-head">
        <strong className="head-title">{selected.length} screens selected</strong>
        <button type="button" className="icon-btn" aria-label="Deselect" onClick={() => onSelect(new Set())}>
          ✕
        </button>
      </header>
      <div className="inspector-body">
        <fieldset>
          <legend>Align</legend>
          <div className="triple">
            {ALIGN.map((a) => (
              <button key={a.edge} type="button" onClick={() => setRaster(applyPositions(raster, alignRects(selected, a.edge)))}>
                {a.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Arrange</legend>
          <button type="button" onClick={row}>
            Row, left to right
          </button>
          <span className="field-hint">Keeps the current left-to-right order and uses the gap set in the toolbar ({gap} px).</span>
        </fieldset>
      </div>
      <footer className="inspector-foot">
        <span />
        <button
          type="button"
          className="danger"
          onClick={() => {
            setRaster(removeScreens(raster, selected.map((r) => r.id)));
            onSelect(new Set());
          }}
        >
          Remove from raster
        </button>
      </footer>
    </>
  );
}

function UnitSelect({ value, onChange }: { value: Unit; onChange: (unit: Unit) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Unit)}>
      {UNITS.map((u) => (
        <option key={u}>{u}</option>
      ))}
    </select>
  );
}
