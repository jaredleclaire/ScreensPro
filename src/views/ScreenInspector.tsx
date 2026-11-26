import { useEffect, useState } from 'react';
import { duplicateScreen } from '../core/project';
import { ORIGIN } from '../core/scene';
import { formatAspect, KIND_LABEL, removedTiles, TILE_PRESETS, sizeFromDiagonal, tileCount, withRemoved } from '../core/screen';
import type { FixedScreen, LedScreen, Placement, Screen } from '../core/types';
import { fromMm, MM_PER_UNIT, toMm, type Unit } from '../core/units';
import { useStore } from '../state/store';
import { Field, NumberInput, TextInput } from '../ui/fields';
import { fmtInt, fmtPercent, fmtRes, fmtSize, type Row } from './rows';
import { ScaleFields } from './ScaleFields';
import { TileMap } from './TileMap';

interface Props {
  row: Row;
  onSelect: (id: string | null) => void;
}

export function ScreenInspector({ row, onSelect }: Props) {
  const { project, dispatch } = useStore();
  const s = row.screen;
  const unit = project.settings.displayUnit;
  const update = (patch: Partial<Screen>) => dispatch({ type: 'replaceScreen', screen: { ...s, ...patch } as Screen });

  const duplicate = () => {
    const copy = duplicateScreen(s, project.screens);
    dispatch({ type: 'addScreen', screen: copy, afterId: s.id });
    onSelect(copy.id);
  };
  const remove = () => {
    dispatch({ type: 'deleteScreens', ids: [s.id] });
    onSelect(null);
  };

  return (
    <aside className="inspector" aria-label="Screen details">
      <header className="inspector-head">
        <ColorInput value={s.color} onCommit={(color) => update({ color })} />
        <TextInput className="title-input" ariaLabel="Screen name" value={s.name} onCommit={(name) => update({ name })} />
        <button type="button" className="icon-btn" aria-label="Close details" onClick={() => onSelect(null)}>
          ✕
        </button>
      </header>

      {row.issues.length > 0 && (
        <ul className="issues">
          {row.issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}

      <div className="inspector-body">
        <dl className="facts">
          <dt>Type</dt>
          <dd>{KIND_LABEL[s.kind]}</dd>
          <dt>Native</dt>
          <dd>
            {fmtRes(row.native)} <span className="muted">· {formatAspect(row.native)}</span>
          </dd>
          <dt>Size</dt>
          <dd>{fmtSize(row.mm, unit)}</dd>
          <dt>Density</dt>
          <dd>
            {row.ppi.toFixed(2)} PPI <span className="muted">· {row.pitch.toFixed(2)} mm pitch</span>
          </dd>
          <dt>Design</dt>
          <dd>
            {fmtRes(row.design)} <span className="muted">· {fmtPercent(row.factor)} of native</span>
          </dd>
          <dt>Pixels</dt>
          <dd>{fmtInt(row.pixels)}</dd>
          {s.kind === 'led' && (
            <>
              <dt>Tiles</dt>
              <dd>
                {fmtInt(tileCount(s))}
                {removedTiles(s).length > 0 && <span className="muted"> · {removedTiles(s).length} removed</span>}
              </dd>
            </>
          )}
        </dl>

        {s.kind === 'led' ? <LedFields screen={s} update={update} replace={(screen) => dispatch({ type: 'replaceScreen', screen })} /> : <FixedFields screen={s} unit={unit} update={update} />}

        <fieldset>
          <legend>Scaling</legend>
          <ScaleFields
            scale={s.scale}
            onChange={(scale) => {
              const { scale: _old, ...rest } = s;
              dispatch({ type: 'replaceScreen', screen: (scale ? { ...rest, scale } : rest) as Screen });
            }}
            ctx={project.settings}
            native={row.native}
            resolved={row.design}
            inheritLabel={`Default density (${project.settings.density} px/${project.settings.unit})`}
          />
          <span className="field-hint">Sets this screen's design resolution wherever it is used. A design raster can still replace it for that raster.</span>
        </fieldset>

        <PlacementFields
          placement={s.placement}
          unit={unit}
          onChange={(placement) => {
            const { placement: _old, ...rest } = s;
            dispatch({ type: 'replaceScreen', screen: (placement ? { ...rest, placement } : rest) as Screen });
          }}
        />

        <Field label="Tags" hint="Comma-separated. Used for filtering and grouping.">
          <TextInput
            value={s.tags.join(', ')}
            placeholder="stage, portals"
            onCommit={(text) => update({ tags: [...new Set(text.split(',').map((t) => t.trim()).filter(Boolean))] })}
          />
        </Field>
        <Field label="Notes">
          <TextInput value={s.notes} onCommit={(notes) => update({ notes })} />
        </Field>
      </div>

      <footer className="inspector-foot">
        <button type="button" onClick={duplicate}>
          Duplicate
        </button>
        <button type="button" className="danger" onClick={remove}>
          Delete
        </button>
      </footer>
    </aside>
  );
}

function LedFields({ screen, update, replace }: { screen: LedScreen; update: (patch: Partial<LedScreen>) => void; replace: (screen: LedScreen) => void }) {
  const t = screen.tile;
  const preset = TILE_PRESETS.find((p) => p.pxW === t.pxW && p.pxH === t.pxH && p.mmW === t.mmW && p.mmH === t.mmH);
  const setTile = (patch: Partial<LedScreen['tile']>) => update({ tile: { ...t, name: 'Custom', ...patch } });
  // Removed tiles that fall outside a smaller grid are forgotten, so growing it again brings back whole rows.
  const setGrid = (patch: { cols?: number; rows?: number }) => replace(withRemoved({ ...screen, ...patch }, screen.removed ?? []));
  return (
    <fieldset>
      <legend>LED tiles</legend>
      <Field label="Tile">
        <select
          value={preset?.name ?? 'custom'}
          onChange={(e) => {
            const p = TILE_PRESETS.find((x) => x.name === e.target.value);
            if (p) update({ tile: { ...p } });
          }}
        >
          {!preset && <option value="custom">Custom</option>}
          {TILE_PRESETS.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
        </select>
      </Field>
      <div className="pair">
        <Field label="Tile px W">
          <NumberInput value={t.pxW} integer min={1} onCommit={(pxW) => setTile({ pxW })} />
        </Field>
        <Field label="Tile px H">
          <NumberInput value={t.pxH} integer min={1} onCommit={(pxH) => setTile({ pxH })} />
        </Field>
      </div>
      <div className="pair">
        <Field label="Tile mm W">
          <NumberInput value={t.mmW} min={0.1} onCommit={(mmW) => setTile({ mmW })} />
        </Field>
        <Field label="Tile mm H">
          <NumberInput value={t.mmH} min={0.1} onCommit={(mmH) => setTile({ mmH })} />
        </Field>
      </div>
      <div className="pair">
        <Field label="Columns">
          <NumberInput value={screen.cols} integer min={1} onCommit={(cols) => setGrid({ cols })} />
        </Field>
        <Field label="Rows">
          <NumberInput value={screen.rows} integer min={1} onCommit={(rows) => setGrid({ rows })} />
        </Field>
      </div>
      {Number.isInteger(screen.cols) && Number.isInteger(screen.rows) && screen.cols >= 1 && screen.rows >= 1 && <TileMap screen={screen} onChange={replace} />}
    </fieldset>
  );
}

function FixedFields({ screen, unit, update }: { screen: FixedScreen; unit: Unit; update: (patch: Partial<FixedScreen>) => void }) {
  const diagonalIn = Math.hypot(screen.mmW, screen.mmH) / MM_PER_UNIT.in;
  return (
    <fieldset>
      <legend>{screen.kind === 'projection' ? 'Projection surface' : 'Panel'}</legend>
      <div className="pair">
        <Field label="Pixels W">
          <NumberInput value={screen.pxW} integer min={1} onCommit={(pxW) => update({ pxW })} />
        </Field>
        <Field label="Pixels H">
          <NumberInput value={screen.pxH} integer min={1} onCommit={(pxH) => update({ pxH })} />
        </Field>
      </div>
      <div className="pair">
        <Field label={`Width (${unit})`}>
          <NumberInput value={fromMm(screen.mmW, unit)} decimals={3} min={0.001} onCommit={(v) => update({ mmW: toMm(v, unit) })} />
        </Field>
        <Field label={`Height (${unit})`}>
          <NumberInput value={fromMm(screen.mmH, unit)} decimals={3} min={0.001} onCommit={(v) => update({ mmH: toMm(v, unit) })} />
        </Field>
      </div>
      <Field label="Diagonal (in)" hint="Editing this sets width and height from the pixel aspect ratio.">
        <NumberInput
          value={diagonalIn}
          decimals={1}
          min={0.1}
          onCommit={(d) => {
            const size = sizeFromDiagonal(d * MM_PER_UNIT.in, { width: screen.pxW, height: screen.pxH });
            update({ mmW: size.width, mmH: size.height });
          }}
        />
      </Field>
    </fieldset>
  );
}

const AXES: { key: 'x' | 'y' | 'z'; label: string }[] = [
  { key: 'x', label: 'X' },
  { key: 'y', label: 'Y (up)' },
  { key: 'z', label: 'Z' },
];
const TURNS: { key: 'rotY' | 'rotX' | 'rotZ'; label: string }[] = [
  { key: 'rotY', label: 'Pan °' },
  { key: 'rotX', label: 'Tilt °' },
  { key: 'rotZ', label: 'Roll °' },
];

function PlacementFields({ placement, unit, onChange }: { placement: Placement | undefined; unit: Unit; onChange: (p: Placement | undefined) => void }) {
  if (!placement) {
    return (
      <fieldset>
        <legend>Position</legend>
        <span className="field-hint">Not placed. Screens with a position appear in the 3D view on spec sheets.</span>
        <button type="button" onClick={() => onChange({ ...ORIGIN })}>
          Set position
        </button>
      </fieldset>
    );
  }
  return (
    <fieldset>
      <legend>Position</legend>
      <div className="triple">
        {AXES.map(({ key, label }) => (
          <Field key={key} label={`${label} (${unit})`}>
            <NumberInput value={fromMm(placement[key], unit)} decimals={3} onCommit={(v) => onChange({ ...placement, [key]: toMm(v, unit) })} />
          </Field>
        ))}
      </div>
      <div className="triple">
        {TURNS.map(({ key, label }) => (
          <Field key={key} label={label}>
            <NumberInput value={placement[key]} decimals={2} onCommit={(v) => onChange({ ...placement, [key]: v })} />
          </Field>
        ))}
      </div>
      <span className="field-hint">Measured to the center of the bottom edge. X is to the audience's right, Z toward the audience. Positive pan turns the face toward +X.</span>
      <button type="button" onClick={() => onChange(undefined)}>
        Remove position
      </button>
    </fieldset>
  );
}

/** Color well that commits once when the picker closes, so a drag is one undo step. */
function ColorInput({ value, onCommit }: { value: string; onCommit: (color: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      type="color"
      className="color-well"
      aria-label="Screen color"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
    />
  );
}
