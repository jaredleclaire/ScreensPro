import type { ScaleContext, ScaleSpec, Size } from '../core/types';
import { UNITS, type Unit } from '../core/units';
import { Field, NumberInput } from '../ui/fields';

type Choice = 'fallback' | 'inherit' | 'density' | 'native' | 'manual' | 'factor';

interface Props {
  scale: ScaleSpec | undefined;
  onChange: (scale: ScaleSpec | undefined) => void;
  /** The density an inherited density spec resolves to here. */
  ctx: ScaleContext;
  native: Size;
  /** The current design size; seeds manual and factor when switching to them. */
  resolved: Size;
  /** Label for density mode at the context's density. */
  inheritLabel: string;
  /**
   * When given, no spec means "use something defined elsewhere" and this labels that choice.
   * Otherwise no spec means density mode at the context's density.
   */
  fallbackLabel?: string;
}

/** Scale mode picker with the fields each mode needs. Used for a screen and for a raster entry's override. */
export function ScaleFields({ scale, onChange, ctx, native, resolved, inheritLabel, fallbackLabel }: Props) {
  const hasFallback = fallbackLabel !== undefined;
  const choice: Choice = !scale ? (hasFallback ? 'fallback' : 'inherit') : scale.mode === 'density' && scale.density === undefined ? 'inherit' : scale.mode;

  const setChoice = (c: Choice) => {
    const keep = scale && scale.mode !== 'native' && scale.preserveAspect ? { preserveAspect: true } : {};
    if (c === 'fallback') onChange(undefined);
    if (c === 'inherit') onChange(hasFallback || keep.preserveAspect ? { mode: 'density', ...keep } : undefined);
    if (c === 'native') onChange({ mode: 'native' });
    if (c === 'density') onChange({ mode: 'density', density: ctx.density, unit: ctx.unit, ...keep });
    if (c === 'manual') onChange({ mode: 'manual', width: resolved.width, height: resolved.height, ...keep });
    if (c === 'factor') onChange({ mode: 'factor', factor: Number((resolved.width / native.width).toFixed(4)), ...keep });
  };

  // Options shared by every mode except native. With no spec they start from an inherited density spec.
  const opts = scale && scale.mode !== 'native' ? scale : null;
  const setOpt = (p: { roundToEven?: boolean; preserveAspect?: boolean }) => onChange({ ...(opts ?? { mode: 'density' as const }), ...p });

  return (
    <>
      <Field label="Mode">
        <select value={choice} onChange={(e) => setChoice(e.target.value as Choice)}>
          {hasFallback && <option value="fallback">{fallbackLabel}</option>}
          <option value="inherit">{inheritLabel}</option>
          <option value="density">Custom density</option>
          <option value="native">Native (bypass)</option>
          <option value="manual">Manual</option>
          <option value="factor">Factor</option>
        </select>
      </Field>

      {scale?.mode === 'density' && choice === 'density' && (
        <div className="pair">
          <Field label="Pixels per unit">
            <NumberInput value={scale.density ?? ctx.density} min={0.001} onCommit={(density) => onChange({ ...scale, density })} />
          </Field>
          <Field label="Unit">
            <UnitSelect value={scale.unit ?? ctx.unit} onChange={(unit) => onChange({ ...scale, unit })} />
          </Field>
        </div>
      )}
      {scale?.mode === 'manual' && (
        <div className="pair">
          <Field label="Width">
            <NumberInput value={scale.width} integer min={1} onCommit={(width) => onChange({ ...scale, width })} />
          </Field>
          <Field label="Height" hint={scale.preserveAspect ? 'Set by the aspect lock' : undefined}>
            {scale.preserveAspect ? (
              <input value={resolved.height} disabled aria-label="Height" />
            ) : (
              <NumberInput value={scale.height} integer min={1} onCommit={(height) => onChange({ ...scale, height })} />
            )}
          </Field>
        </div>
      )}
      {scale?.mode === 'factor' && (
        <Field label="Factor" hint="Multiplies the native resolution.">
          <NumberInput value={scale.factor} min={0.0001} onCommit={(factor) => onChange({ ...scale, factor })} />
        </Field>
      )}

      {choice !== 'native' && choice !== 'fallback' && (
        <>
          <label className="check">
            <input type="checkbox" checked={opts?.preserveAspect ?? false} onChange={(e) => setOpt({ preserveAspect: e.target.checked })} />
            Lock to native aspect ratio
          </label>
          {choice !== 'inherit' && (
            <label className="check">
              <input type="checkbox" checked={opts?.roundToEven ?? ctx.roundToEven} onChange={(e) => setOpt({ roundToEven: e.target.checked })} />
              Round to even pixels
            </label>
          )}
        </>
      )}
    </>
  );
}

export function UnitSelect({ value, onChange }: { value: Unit; onChange: (unit: Unit) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Unit)}>
      {UNITS.map((u) => (
        <option key={u}>{u}</option>
      ))}
    </select>
  );
}
