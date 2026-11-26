import { useEffect, useMemo, useRef, useState } from 'react';
import { afterEffectsScript } from '../core/afterEffects';
import { buildCompLayout, DEFAULT_DURATION, DEFAULT_FRAME_RATE } from '../core/comps';
import { chooseScreens, layoutDelivery, newDelivery, pixelMapCsv, type DeliveryLayout, type Region } from '../core/delivery';
import { encodeExr } from '../core/exr';
import { newId } from '../core/project';
import { allTags, KIND_LABEL } from '../core/screen';
import { DEFAULT_STMAP, stMap, type StMapDirection, type StMapOptions } from '../core/stmap';
import type { Delivery, Screen, ScreenKind, Size } from '../core/types';
import { useStore } from '../state/store';
import { download, fileStem } from '../ui/download';
import { Field, NumberInput, TextInput } from '../ui/fields';
import { coordText, OriginMark } from './OriginMark';
import { fmtMegapixels, fmtPercent } from './rows';
import { TileGaps } from './TileGaps';

const KINDS: ScreenKind[] = ['led', 'projection', 'monitor'];

export function DeliveryView() {
  const { project, dispatch } = useStore();
  const [deliveryId, setDeliveryId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const delivery = project.deliveries.find((d) => d.id === deliveryId) ?? project.deliveries[0] ?? null;
  const layout = useMemo(() => (delivery ? layoutDelivery(project, delivery) : null), [project, delivery]);

  const create = () => {
    const names = new Set(project.deliveries.map((d) => d.name));
    let name = 'Delivery';
    for (let n = 2; names.has(name); n++) name = `Delivery ${n}`;
    const next = newDelivery(name, (delivery?.designRasterId ?? project.designRasters[0]?.id)!);
    dispatch({ type: 'saveDelivery', delivery: next });
    setDeliveryId(next.id);
  };

  if (!project.designRasters.length) {
    return (
      <div className="empty-state">
        <h2>Deliveries are packed from a design raster</h2>
        <p>Create a design raster on the Design tab first. A delivery takes its screens and packs them into the smallest raster it can.</p>
      </div>
    );
  }
  if (!delivery || !layout) {
    return (
      <div className="empty-state">
        <h2>No deliveries yet</h2>
        <p>A delivery repacks a design raster as tightly as possible, for all of its screens or only the ones you pick, such as the stage screens.</p>
        <button type="button" className="primary" onClick={create}>
          Create delivery
        </button>
      </div>
    );
  }

  const save = (patch: Partial<Delivery>) => dispatch({ type: 'saveDelivery', delivery: { ...delivery, ...patch } });

  const setOverride = (id: string, patch: { source?: 'scaled' | 'native' | undefined; lockRotation?: boolean }) => {
    const next = { ...delivery.overrides[id], ...patch };
    if (next.source === undefined) delete next.source;
    if (!next.lockRotation) delete next.lockRotation;
    const overrides = { ...delivery.overrides, [id]: next };
    if (!Object.keys(next).length) delete overrides[id];
    save({ overrides });
  };

  const duplicate = () => {
    const names = new Set(project.deliveries.map((d) => d.name));
    let name = `${delivery.name} copy`;
    for (let n = 2; names.has(name); n++) name = `${delivery.name} copy ${n}`;
    const copy: Delivery = { ...delivery, id: newId(), name };
    dispatch({ type: 'saveDelivery', delivery: copy });
    setDeliveryId(copy.id);
  };

  const total = layout.size.width * layout.size.height;

  return (
    <div className="design-view">
      <aside className="side wide" aria-label="Delivery settings">
        <div className="side-head">
          <select aria-label="Delivery" value={delivery.id} onChange={(e) => setDeliveryId(e.target.value)}>
            {project.deliveries.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <button type="button" onClick={create}>
            New
          </button>
        </div>
        <div className="side-body">
          <Field label="Name">
            <TextInput value={delivery.name} onCommit={(name) => save({ name })} />
          </Field>
          <Field label="Design raster">
            <select value={delivery.designRasterId} onChange={(e) => save({ designRasterId: e.target.value })}>
              {project.designRasters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <ScreenPicker delivery={delivery} layout={layout} onChange={(screenIds) => save({ screenIds })} />

          <fieldset>
            <legend>Packing</legend>
            <Field label="Pack screens at">
              <select value={delivery.defaultSource} onChange={(e) => save({ defaultSource: e.target.value as Delivery['defaultSource'] })}>
                <option value="scaled">Design (scaled) size</option>
                <option value="native">Native resolution</option>
              </select>
            </Field>
            <div className="pair">
              <Field label="Padding (px)" hint="Gap between screens.">
                <NumberInput value={delivery.padding} integer min={0} onCommit={(padding) => save({ padding })} />
              </Field>
              <Field label="Align to (px)" hint="Positions snap to multiples.">
                <NumberInput value={delivery.align} integer min={1} onCommit={(align) => save({ align })} />
              </Field>
            </div>
            <label className="check">
              <input type="checkbox" checked={delivery.allowRotation} onChange={(e) => save({ allowRotation: e.target.checked })} />
              Allow 90° rotation
            </label>
          </fieldset>

          <StMapExport layout={layout} name={delivery.name} />
          <AfterEffectsExport delivery={delivery} disabled={!layout.regions.length} />

          <button type="button" onClick={duplicate}>
            Duplicate delivery
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              dispatch({ type: 'deleteDelivery', id: delivery.id });
              setDeliveryId(null);
            }}
          >
            Delete delivery
          </button>
        </div>
      </aside>

      <div className="design-main">
        <div className="toolbar">
          <strong>
            {layout.size.width} × {layout.size.height}
          </strong>
          <span className="muted">
            {fmtMegapixels(total)} · {fmtPercent(layout.fill)} filled · {layout.regions.length} {layout.regions.length === 1 ? 'screen' : 'screens'} from “{layout.rasterName}”
          </span>
          <span className="spacer" />
          <button type="button" disabled={!layout.regions.length} onClick={() => download(`${fileStem(delivery.name, 'delivery')}_pixel_map.csv`, pixelMapCsv(layout), 'text/csv')}>
            Download pixel map (CSV)
          </button>
        </div>
        {layout.missing.length > 0 && (
          <div className="notice" role="status">
            ⚠ Chosen for this delivery but not in the design raster, so left out: {layout.missing.map((s) => s.name).join(', ')}
          </div>
        )}
        {layout.regions.length === 0 ? (
          <p className="empty">This delivery has no screens. {layout.candidates.length ? 'Tick the screens to include in the panel on the left.' : 'The design raster is empty.'}</p>
        ) : (
          <>
            <Preview layout={layout} name={delivery.name} activeId={activeId} onActive={setActiveId} />
            <PixelMap layout={layout} delivery={delivery} activeId={activeId} onActive={setActiveId} setOverride={setOverride} />
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- ST maps

const DIRECTIONS: { id: StMapDirection; label: string; file: string; hint: string }[] = [
  { id: 'designToDelivery', label: 'Design → delivery', file: 'design-to-delivery', hint: 'Apply to a design render to produce the delivery.' },
  { id: 'deliveryToDesign', label: 'Delivery → design', file: 'delivery-to-design', hint: 'Apply to a delivery to unpack it into the design layout.' },
];

function StMapExport({ layout, name }: { layout: DeliveryLayout; name: string }) {
  const [options, setOptions] = useState<StMapOptions>(DEFAULT_STMAP);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (d: (typeof DIRECTIONS)[number]) => {
    setBusy(`Writing ${d.label}…`);
    setError(null);
    try {
      // Let the status text paint before encoding starts.
      await new Promise((r) => setTimeout(r));
      const map = stMap(layout, d.id, options);
      const chunks = await encodeExr({ width: map.width, height: map.height, channels: ['R', 'G', 'B', 'A'], compression: 'zip', fillRow: map.fillRow });
      download(`${fileStem(name, 'delivery')}_stmap_${d.file}_${map.width}x${map.height}.exr`, chunks, 'image/x-exr');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <fieldset>
      <legend>ST maps (EXR)</legend>
      <span className="field-hint">32-bit float. Red and green say where to sample the source image; alpha is 1 inside screens.</span>
      <Field label="V = 0 at">
        <select value={options.vOrigin} onChange={(e) => setOptions({ ...options, vOrigin: e.target.value as StMapOptions['vOrigin'] })}>
          <option value="bottom">Bottom of the image (Nuke STMap)</option>
          <option value="top">Top of the image</option>
        </select>
      </Field>
      <Field label="0 to 1 spans">
        <select value={options.normalize} onChange={(e) => setOptions({ ...options, normalize: e.target.value as StMapOptions['normalize'] })}>
          <option value="center">Image edges (Nuke STMap)</option>
          <option value="edge">First to last pixel center</option>
        </select>
      </Field>
      {DIRECTIONS.map((d) => (
        <div key={d.id} className="field">
          <button type="button" disabled={!layout.regions.length || !!busy} onClick={() => void save(d)}>
            {d.label}
          </button>
          <span className="field-hint">{d.hint}</span>
        </div>
      ))}
      {busy && (
        <span className="field-hint" role="status">
          {busy}
        </span>
      )}
      {error && (
        <span className="field-hint warn-text" role="alert">
          {error}
        </span>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------- After Effects

/** A script that builds the design, screen and delivery comps in After Effects. */
function AfterEffectsExport({ delivery, disabled }: { delivery: Delivery; disabled: boolean }) {
  const { project } = useStore();
  const [frameRate, setFrameRate] = useState(DEFAULT_FRAME_RATE);
  const [duration, setDuration] = useState(DEFAULT_DURATION);
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const several = project.deliveries.length > 1;
  const save = () => {
    setError(null);
    try {
      const everything = all && several;
      const layout = buildCompLayout(project, everything ? project.deliveries : [delivery], { frameRate, duration });
      const stem = everything ? fileStem(project.name, 'project') : fileStem(delivery.name, 'delivery');
      download(`${stem}_after_effects.jsx`, afterEffectsScript(layout), 'text/plain');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <fieldset>
      <legend>After Effects</legend>
      <span className="field-hint">A script that builds the design comp, one comp per screen and the delivery comp. Author in the design comp; render the delivery comp.</span>
      <div className="pair">
        <Field label="Frame rate (fps)">
          <NumberInput value={frameRate} min={1} decimals={3} onCommit={setFrameRate} />
        </Field>
        <Field label="Duration (s)">
          <NumberInput value={duration} min={1} decimals={3} onCommit={setDuration} />
        </Field>
      </div>
      {several && (
        <label className="check">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          Include every delivery in the project
        </label>
      )}
      <div className="field">
        <button type="button" disabled={disabled && !(all && several)} onClick={save}>
          Download script (.jsx)
        </button>
        <span className="field-hint">In After Effects: File → Scripts → Run Script File.</span>
      </div>
      {error && (
        <span className="field-hint warn-text" role="alert">
          {error}
        </span>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------- preview

function Preview({ layout, name, activeId, onActive }: { layout: DeliveryLayout; name: string; activeId: string | null; onActive: (id: string | null) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { size } = layout;
  const k = box.width ? Math.max(0.001, Math.min((box.width - 48) / size.width, (box.height - 64) / size.height)) : 0;
  const tx = (box.width - size.width * k) / 2;
  const ty = (box.height - size.height * k) / 2 + 8;
  const font = 12 / (k || 1);
  const pad = 6 / (k || 1);

  return (
    <div className="canvas static" ref={wrap}>
      {k > 0 && (
        <svg width="100%" height="100%" role="img" aria-label={`Packed delivery raster ${name}, ${size.width} by ${size.height} pixels`}>
          <g transform={`translate(${tx} ${ty}) scale(${k})`}>
            <rect className="raster-bg" width={size.width} height={size.height} vectorEffect="non-scaling-stroke" />
            {layout.regions.map((r) => {
              const { x, y, width, height } = r.dst;
              const chars = Math.floor((width * k - 12) / 6.6);
              const clip = (s: string) => (s.length <= chars ? s : chars > 3 ? `${s.slice(0, chars - 1)}…` : '');
              const h = height * k;
              const title = `${r.rotated ? '↻ ' : ''}${r.screen.name}`;
              const coord = coordText(x, y);
              const inline = h < 58 && `${title}  ${coord}`.length <= chars;
              return (
                <g key={r.id} className={`entry static${r.id === activeId ? ' selected' : ''}`} onPointerEnter={() => onActive(r.id)} onPointerLeave={() => onActive(null)}>
                  <rect x={x} y={y} width={width} height={height} fill={r.screen.color} fillOpacity={0.3} stroke={r.screen.color} vectorEffect="non-scaling-stroke" />
                  <TileGaps screen={r.screen} rect={r.dst} rotated={r.rotated} fill="var(--surface)" />
                  {h >= 22 && (
                    <text x={x + pad} y={y + pad + font * 0.85} fontSize={font} className="entry-name">
                      {inline ? `${title}  ${coord}` : clip(title)}
                    </text>
                  )}
                  {h >= 40 && (
                    <text x={x + pad} y={y + pad + font * 2.15} fontSize={font} className="entry-size">
                      {clip(`${width} × ${height}`)}
                    </text>
                  )}
                  {h >= 58 && (
                    <text x={x + pad} y={y + pad + font * 3.45} fontSize={font} className="entry-size">
                      {clip(coord)}
                    </text>
                  )}
                  {width * k >= 10 && h >= 10 && <OriginMark x={x} y={y} k={k} />}
                </g>
              );
            })}
          </g>
          <text className="raster-caption" x={tx} y={ty - 8}>
            {name} · {size.width} × {size.height}
          </text>
        </svg>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- pixel map

const rectText = (r: Region['src']) => `${r.x}, ${r.y} · ${r.width} × ${r.height}`;

interface PixelMapProps {
  layout: DeliveryLayout;
  delivery: Delivery;
  activeId: string | null;
  onActive: (id: string | null) => void;
  setOverride: (id: string, patch: { source?: 'scaled' | 'native' | undefined; lockRotation?: boolean }) => void;
}

function PixelMap({ layout, delivery, activeId, onActive, setOverride }: PixelMapProps) {
  return (
    <div className="pixel-map">
      <table className="grid">
        <thead>
          <tr>
            <th className="plain">Screen</th>
            <th className="plain">Packed at</th>
            <th className="plain num">In design raster</th>
            <th className="plain num">In delivery</th>
            <th className="plain">Rotation</th>
          </tr>
        </thead>
        <tbody>
          {layout.regions.map((r) => {
            const o = delivery.overrides[r.id] ?? {};
            return (
              <tr key={r.id} className={r.id === activeId ? 'selected' : undefined} onPointerEnter={() => onActive(r.id)} onPointerLeave={() => onActive(null)}>
                <td className="name-cell">
                  <span className="swatch" style={{ background: r.screen.color }} />
                  {r.screen.name}
                </td>
                <td>
                  <select
                    className="cell-select"
                    aria-label={`Pack ${r.screen.name} at`}
                    value={o.source ?? ''}
                    onChange={(e) => setOverride(r.id, { source: (e.target.value || undefined) as 'scaled' | 'native' | undefined })}
                  >
                    <option value="">Default ({delivery.defaultSource === 'scaled' ? 'design size' : 'native'})</option>
                    <option value="scaled">Design size</option>
                    <option value="native">Native</option>
                  </select>
                </td>
                <td className="num">{rectText(r.src)}</td>
                <td className="num">{rectText(r.dst)}</td>
                <td>
                  {delivery.allowRotation ? (
                    <label className="check">
                      <input type="checkbox" checked={!!o.lockRotation} onChange={(e) => setOverride(r.id, { lockRotation: e.target.checked })} />
                      Lock
                      {r.rotated && <span className="tag">90° clockwise</span>}
                    </label>
                  ) : (
                    <span className="muted">Off</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- screens

/** Which of the design raster's screens the delivery includes. */
function ScreenPicker({ delivery, layout, onChange }: { delivery: Delivery; layout: DeliveryLayout; onChange: (screenIds: string[] | null) => void }) {
  const { candidates } = layout;
  const included = new Set(layout.regions.map((r) => r.id));
  const set = (ids: Iterable<string>) => onChange(chooseScreens(layout, ids));
  const toggle = (id: string) => {
    const next = new Set(included);
    if (!next.delete(id)) next.add(id);
    set(next);
  };
  const only = (match: (s: Screen) => boolean) => set(candidates.filter(match).map((s) => s.id));
  const kinds = KINDS.filter((k) => candidates.some((s) => s.kind === k));
  const tags = allTags(candidates);

  return (
    <fieldset>
      <legend>Screens</legend>
      <ul className="pick-list">
        {candidates.map((s) => (
          <li key={s.id}>
            <label className="check">
              <input type="checkbox" checked={included.has(s.id)} onChange={() => toggle(s.id)} />
              <span className="swatch" style={{ background: s.color }} />
              {s.name}
            </label>
          </li>
        ))}
      </ul>
      {candidates.length === 0 && <span className="field-hint">The design raster has no screens yet. Add them on the Design tab.</span>}
      <span className="field-hint">
        {delivery.screenIds === null
          ? 'All screens. Screens added to the design raster later are included automatically.'
          : `${included.size} of ${candidates.length} screens. Screens added to the design raster later start unticked.`}
      </span>
      {candidates.length > 1 && (
        <div className="field">
          <span className="field-label">Select only</span>
          <div className="chips wrap">
            <button type="button" className="chip" onClick={() => onChange(null)}>
              All
            </button>
            <button type="button" className="chip" onClick={() => onChange([])}>
              None
            </button>
            {kinds.length > 1 &&
              kinds.map((k) => (
                <button key={k} type="button" className="chip" onClick={() => only((s) => s.kind === k)}>
                  {KIND_LABEL[k]}
                </button>
              ))}
            {tags.map((t) => (
              <button key={t} type="button" className="chip" onClick={() => only((s) => s.tags.includes(t))}>
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
    </fieldset>
  );
}
