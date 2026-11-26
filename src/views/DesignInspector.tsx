import { alignRects, applyPositions, arrangeRow, coverage, removeScreens, type AlignEdge, type Placed } from '../core/design';
import { nativeRes, sizeMm } from '../core/screen';
import { describeScale } from '../core/scale';
import type { DesignRaster, ScaleSpec, Size } from '../core/types';
import { MM_PER_UNIT } from '../core/units';
import { Field, NumberInput, TextInput } from '../ui/fields';
import { fmtInt, fmtPercent, fmtRes } from './rows';
import { ScaleFields, UnitSelect } from './ScaleFields';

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
          <span className="field-hint">Applies to screens scaled by the default density. Screens with their own density, native, manual or factor scaling keep it. Positions are not changed.</span>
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

function EntryPanel({ raster, rect, setRaster, onSelect }: Props & { rect: Placed }) {
  const { entry, screen } = rect;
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
          <ScaleFields
            scale={entry.scale}
            onChange={(scale) => patchEntry({ scale })}
            ctx={raster}
            native={native}
            resolved={rect}
            fallbackLabel={`Screen setting (${describeScale(screen.scale, raster)})`}
            inheritLabel={`Raster density (${raster.density} px/${raster.unit})`}
          />
          <span className="field-hint">Screen setting follows the scaling chosen on the Screens tab. Any other mode applies in this raster only.</span>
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
  { edge: 'hcenter', label: 'Center' },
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
