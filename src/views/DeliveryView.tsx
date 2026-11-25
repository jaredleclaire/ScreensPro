import { useEffect, useMemo, useRef, useState } from 'react';
import { layoutDelivery, newDelivery, pixelMapCsv, type DeliveryLayout, type Region } from '../core/delivery';
import { encodeExr } from '../core/exr';
import { allTags, groupMembers } from '../core/groups';
import { newId } from '../core/project';
import { KIND_LABEL } from '../core/screen';
import { DEFAULT_STMAP, stMap, type StMapDirection, type StMapOptions } from '../core/stmap';
import type { Delivery, Group, ScreenKind, Size } from '../core/types';
import { useStore } from '../state/store';
import { download, fileStem } from '../ui/download';
import { Field, NumberInput, TextInput } from '../ui/fields';
import { fmtMegapixels, fmtPercent } from './rows';

const KINDS: ScreenKind[] = ['led', 'projection', 'monitor'];
const NEW_GROUP = '__new__';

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
        <p>A delivery repacks a design raster as tightly as possible, for all of its screens or for a group such as stage screens only.</p>
        <button type="button" className="primary" onClick={create}>
          Create delivery
        </button>
      </div>
    );
  }

  const save = (patch: Partial<Delivery>) => dispatch({ type: 'saveDelivery', delivery: { ...delivery, ...patch } });
  const group = project.groups.find((g) => g.id === delivery.groupId) ?? null;

  const setOverride = (id: string, patch: { source?: 'scaled' | 'native' | undefined; lockRotation?: boolean }) => {
    const next = { ...delivery.overrides[id], ...patch };
    if (next.source === undefined) delete next.source;
    if (!next.lockRotation) delete next.lockRotation;
    const overrides = { ...delivery.overrides, [id]: next };
    if (!Object.keys(next).length) delete overrides[id];
    save({ overrides });
  };

  const pickGroup = (value: string) => {
    if (value === NEW_GROUP) {
      const names = new Set(project.groups.map((g) => g.name));
      let name = 'Group';
      for (let n = 2; names.has(name); n++) name = `Group ${n}`;
      const g: Group = { id: newId(), name, screenIds: [], rule: { kinds: [], tags: [] } };
      dispatch({ type: 'saveGroup', group: g });
      save({ groupId: g.id });
    } else save({ groupId: value || null });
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
          <Field label="Screens">
            <select value={delivery.groupId ?? ''} onChange={(e) => pickGroup(e.target.value)}>
              <option value="">All screens in the design raster</option>
              {project.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  Group: {g.name}
                </option>
              ))}
              <option value={NEW_GROUP}>New group…</option>
            </select>
          </Field>
          {group && <GroupEditor group={group} />}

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
            ⚠ Not in the design raster, so left out: {layout.missing.map((s) => s.name).join(', ')}
          </div>
        )}
        {layout.regions.length === 0 ? (
          <p className="empty">This delivery has no screens. {group ? 'Its group matches nothing placed in the design raster.' : 'The design raster is empty.'}</p>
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
        <select value={options.normalise} onChange={(e) => setOptions({ ...options, normalise: e.target.value as StMapOptions['normalise'] })}>
          <option value="centre">Image edges (Nuke STMap)</option>
          <option value="edge">First to last pixel centre</option>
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
              return (
                <g key={r.id} className={`entry static${r.id === activeId ? ' selected' : ''}`} onPointerEnter={() => onActive(r.id)} onPointerLeave={() => onActive(null)}>
                  <rect x={x} y={y} width={width} height={height} fill={r.screen.color} fillOpacity={0.3} stroke={r.screen.color} vectorEffect="non-scaling-stroke" />
                  {h >= 22 && (
                    <text x={x + pad} y={y + pad + font * 0.85} fontSize={font} className="entry-name">
                      {clip(`${r.rotated ? '↻ ' : ''}${r.screen.name}`)}
                    </text>
                  )}
                  {h >= 40 && (
                    <text x={x + pad} y={y + pad + font * 2.15} fontSize={font} className="entry-size">
                      {clip(`${width} × ${height}`)}
                    </text>
                  )}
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

// ---------------------------------------------------------------- groups

function GroupEditor({ group }: { group: Group }) {
  const { project, dispatch } = useStore();
  const save = (patch: Partial<Group>) => dispatch({ type: 'saveGroup', group: { ...group, ...patch } });
  const members = groupMembers(project.screens, group);
  const memberIds = new Set(members.map((s) => s.id));
  const tags = allTags(project.screens);
  const rule = group.rule;
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  return (
    <fieldset>
      <legend>Group</legend>
      <Field label="Name">
        <TextInput value={group.name} onCommit={(name) => save({ name })} />
      </Field>
      <div className="segmented" role="group" aria-label="How the group picks screens">
        <button type="button" aria-pressed={!!rule} onClick={() => !rule && save({ rule: { kinds: [], tags: [] } })}>
          By rule
        </button>
        <button type="button" aria-pressed={!rule} onClick={() => rule && save({ rule: null, screenIds: [...memberIds] })}>
          By hand
        </button>
      </div>

      {rule ? (
        <>
          <div className="field">
            <span className="field-label">Types {rule.kinds.length === 0 && '(any)'}</span>
            <div className="chips wrap">
              {KINDS.map((k) => (
                <button key={k} type="button" className="chip" aria-pressed={rule.kinds.includes(k)} onClick={() => save({ rule: { ...rule, kinds: toggle(rule.kinds, k) } })}>
                  {KIND_LABEL[k]}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Tags {rule.tags.length === 0 && '(any)'}</span>
            {tags.length ? (
              <div className="chips wrap">
                {tags.map((t) => (
                  <button key={t} type="button" className="chip" aria-pressed={rule.tags.includes(t)} onClick={() => save({ rule: { ...rule, tags: toggle(rule.tags, t) } })}>
                    {t}
                  </button>
                ))}
              </div>
            ) : (
              <span className="field-hint">No tags yet. Add tags to screens on the Screens tab.</span>
            )}
          </div>
          <span className="field-hint">
            Matches {members.length} of {project.screens.length} screens{members.length ? `: ${members.map((s) => s.name).join(', ')}` : ''}.
          </span>
        </>
      ) : (
        <ul className="pick-list">
          {project.screens.map((s) => (
            <li key={s.id}>
              <label className="check">
                <input type="checkbox" checked={memberIds.has(s.id)} onChange={() => save({ screenIds: toggle(group.screenIds, s.id) })} />
                <span className="swatch" style={{ background: s.color }} />
                {s.name}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="row-between">
        <span className="field-hint">Groups are shared by every delivery.</span>
        <button type="button" className="link danger" onClick={() => dispatch({ type: 'deleteGroup', id: group.id })}>
          Delete group
        </button>
      </div>
    </fieldset>
  );
}
