import { useMemo, useState } from 'react';
import { layoutDelivery, type DeliveryLayout } from '../core/delivery';
import type { Rect } from '../core/design';
import { formatAspect, KIND_LABEL, nativeRes, pitchMm, sizeMm } from '../core/screen';
import { moveItem, newSpecSheet, specFacts } from '../core/spec';
import type { Screen, Size, SpecSheet } from '../core/types';
import { useStore } from '../state/store';
import { Field, TextArea, TextInput } from '../ui/fields';
import { fmtRes, fmtSize } from './rows';

const SECTIONS: { key: keyof SpecSheet['show']; label: string }[] = [
  { key: 'deliveryDiagram', label: 'Delivery raster diagram' },
  { key: 'designDiagram', label: 'Design raster diagram' },
  { key: 'screenList', label: 'Screen list' },
  { key: 'pixelMap', label: 'Pixel map' },
];

export function SpecView() {
  const { project, dispatch } = useStore();
  const [sheetId, setSheetId] = useState<string | null>(null);

  const sheet = project.specSheets.find((s) => s.id === sheetId) ?? project.specSheets[0] ?? null;
  const delivery = sheet ? project.deliveries.find((d) => d.id === sheet.deliveryId) : undefined;
  const layout = useMemo(() => (delivery ? layoutDelivery(project, delivery) : null), [project, delivery]);
  const raster = delivery ? project.designRasters.find((r) => r.id === delivery.designRasterId) : undefined;

  const create = () => {
    const titles = new Set(project.specSheets.map((s) => s.title));
    let title = 'Content delivery specification';
    for (let n = 2; titles.has(title); n++) title = `Content delivery specification ${n}`;
    const next = newSpecSheet(title, (sheet?.deliveryId ?? project.deliveries[0]?.id)!);
    dispatch({ type: 'saveSheet', sheet: next });
    setSheetId(next.id);
  };

  if (!project.deliveries.length) {
    return (
      <div className="empty-state">
        <h2>Spec sheets describe a delivery</h2>
        <p>Create a delivery on the Delivery tab first. A spec sheet then documents its raster, screens and pixel map for whoever is making the content.</p>
      </div>
    );
  }
  if (!sheet || !delivery || !layout || !raster) {
    return (
      <div className="empty-state">
        <h2>No spec sheets yet</h2>
        <p>A spec sheet is a printable page with the delivery raster, its screens and pixel map, plus the production details you add.</p>
        <button type="button" className="primary" onClick={create}>
          Create spec sheet
        </button>
      </div>
    );
  }

  const save = (patch: Partial<SpecSheet>) => dispatch({ type: 'saveSheet', sheet: { ...sheet, ...patch } });
  const setField = (i: number, patch: Partial<SpecSheet['fields'][number]>) => save({ fields: sheet.fields.map((f, k) => (k === i ? { ...f, ...patch } : f)) });

  return (
    <div className="design-view spec-view">
      <aside className="side wider" aria-label="Spec sheet editor">
        <div className="side-head">
          <select aria-label="Spec sheet" value={sheet.id} onChange={(e) => setSheetId(e.target.value)}>
            {project.specSheets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <button type="button" onClick={create}>
            New
          </button>
        </div>
        <div className="side-body">
          <Field label="Title">
            <TextInput value={sheet.title} onCommit={(title) => save({ title })} />
          </Field>
          <Field label="Delivery">
            <select value={sheet.deliveryId} onChange={(e) => save({ deliveryId: e.target.value })}>
              {project.deliveries.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>

          <fieldset>
            <legend>Details</legend>
            <span className="field-hint">Rows left empty are not printed.</span>
            {sheet.fields.map((f, i) => (
              <div key={i} className="field-row">
                <TextInput ariaLabel={`Row ${i + 1} label`} placeholder="Label" value={f.label} onCommit={(label) => setField(i, { label })} />
                <TextInput ariaLabel={`${f.label || `Row ${i + 1}`} value`} placeholder="Value" value={f.value} onCommit={(value) => setField(i, { value })} />
                <button type="button" className="icon-btn" aria-label={`Move ${f.label || 'row'} up`} disabled={i === 0} onClick={() => save({ fields: moveItem(sheet.fields, i, -1) })}>
                  ↑
                </button>
                <button type="button" className="icon-btn" aria-label={`Move ${f.label || 'row'} down`} disabled={i === sheet.fields.length - 1} onClick={() => save({ fields: moveItem(sheet.fields, i, 1) })}>
                  ↓
                </button>
                <button type="button" className="icon-btn" aria-label={`Remove ${f.label || 'row'}`} onClick={() => save({ fields: sheet.fields.filter((_, k) => k !== i) })}>
                  ✕
                </button>
              </div>
            ))}
            <button type="button" onClick={() => save({ fields: [...sheet.fields, { label: '', value: '' }] })}>
              Add row
            </button>
          </fieldset>

          <Field label="Notes">
            <TextArea value={sheet.notes} rows={5} onCommit={(notes) => save({ notes })} />
          </Field>

          <fieldset>
            <legend>Sections</legend>
            {SECTIONS.map((s) => (
              <label key={s.key} className="check">
                <input type="checkbox" checked={sheet.show[s.key]} onChange={(e) => save({ show: { ...sheet.show, [s.key]: e.target.checked } })} />
                {s.label}
              </label>
            ))}
          </fieldset>

          <button type="button" className="primary" onClick={() => window.print()}>
            Print or save as PDF
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              dispatch({ type: 'deleteSheet', id: sheet.id });
              setSheetId(null);
            }}
          >
            Delete spec sheet
          </button>
        </div>
      </aside>

      <div className="sheet-wrap">
        <article className="sheet">
          <header className="sheet-head">
            <div>
              <p className="sheet-project">{project.name}</p>
              <h1>{sheet.title}</h1>
            </div>
            <p className="sheet-delivery">
              {delivery.name}
              <br />
              <strong>
                {layout.size.width} × {layout.size.height}
              </strong>
            </p>
          </header>

          <dl className="sheet-facts">
            {[...specFacts(layout, delivery, raster), ...sheet.fields.filter((f) => f.label.trim() && f.value.trim())].map((f, i) => (
              <div key={i}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>

          {sheet.notes.trim() && (
            <section>
              <h2>Notes</h2>
              <p className="sheet-notes">{sheet.notes}</p>
            </section>
          )}

          {sheet.show.deliveryDiagram && (
            <section className="keep">
              <h2>
                Delivery raster <span>{fmtRes(layout.size)}</span>
              </h2>
              <Diagram size={layout.size} items={layout.regions.map((r, i) => ({ n: i + 1, screen: r.screen, rect: r.dst, rotated: r.rotated }))} />
              {layout.regions.some((r) => r.rotated) && <p className="sheet-caption">↻ marks screens turned 90° clockwise: the top of the screen runs down the right-hand side of its region.</p>}
            </section>
          )}

          {sheet.show.designDiagram && (
            <section className="keep">
              <h2>
                Design raster <span>{fmtRes(layout.designSize)}</span>
              </h2>
              <Diagram size={layout.designSize} items={layout.regions.map((r, i) => ({ n: i + 1, screen: r.screen, rect: r.src, rotated: false }))} />
              <p className="sheet-caption">
                Screens are shown at {raster.density} px/{raster.unit}, so each takes up its true share of the picture.
              </p>
            </section>
          )}

          {sheet.show.screenList && (
            <section>
              <h2>Screens</h2>
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Screen</th>
                    <th>Type</th>
                    <th className="num">Native</th>
                    <th className="num">Aspect</th>
                    <th className="num">Physical size</th>
                    <th className="num">Pitch</th>
                  </tr>
                </thead>
                <tbody>
                  {layout.regions.map((r, i) => (
                    <tr key={r.id}>
                      <td>{i + 1}</td>
                      <td>
                        <span className="swatch" style={{ background: r.screen.color }} />
                        {r.screen.name}
                      </td>
                      <td>{KIND_LABEL[r.screen.kind]}</td>
                      <td className="num">{fmtRes(nativeRes(r.screen))}</td>
                      <td className="num">{formatAspect(nativeRes(r.screen))}</td>
                      <td className="num">{fmtSize(sizeMm(r.screen), project.settings.displayUnit)}</td>
                      <td className="num">{pitchMm(r.screen).toFixed(2)} mm</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {sheet.show.pixelMap && <PixelMapTable layout={layout} />}
        </article>
      </div>
    </div>
  );
}

function PixelMapTable({ layout }: { layout: DeliveryLayout }) {
  const cell = (r: Rect) => (
    <>
      <td className="num">{r.x}</td>
      <td className="num">{r.y}</td>
      <td className="num">{r.width}</td>
      <td className="num">{r.height}</td>
    </>
  );
  return (
    <section>
      <h2>Pixel map</h2>
      <table className="pixel-table">
        <thead>
          <tr>
            <th rowSpan={2}>#</th>
            <th rowSpan={2}>Screen</th>
            <th colSpan={4} className="group">
              In design raster
            </th>
            <th colSpan={4} className="group">
              In delivery raster
            </th>
            <th rowSpan={2}>Notes</th>
          </tr>
          <tr>
            {['X', 'Y', 'W', 'H', 'X', 'Y', 'W', 'H'].map((h, i) => (
              <th key={i} className="num">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {layout.regions.map((r, i) => (
            <tr key={r.id}>
              <td>{i + 1}</td>
              <td>
                <span className="swatch" style={{ background: r.screen.color }} />
                {r.screen.name}
              </td>
              {cell(r.src)}
              {cell(r.dst)}
              <td>{[r.rotated && '↻ 90° clockwise', r.source === 'native' && 'native resolution'].filter(Boolean).join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const DIAGRAM_W = 700;
const DIAGRAM_H = 340;

/** Raster outline with numbered screens. Names are added where they fit; the tables carry the rest. */
function Diagram({ size, items }: { size: Size; items: { n: number; screen: Screen; rect: Rect; rotated: boolean }[] }) {
  const k = Math.min(DIAGRAM_W / size.width, DIAGRAM_H / size.height);
  const font = 11 / k;
  return (
    <svg className="sheet-diagram" width={size.width * k} height={size.height * k} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label="Raster layout with numbered screens">
      <rect className="diagram-bg" width={size.width} height={size.height} vectorEffect="non-scaling-stroke" />
      {items.map(({ n, screen, rect, rotated }) => {
        const w = rect.width * k;
        const h = rect.height * k;
        const tag = `${n}${rotated ? ' ↻' : ''}`;
        const full = `${tag}  ${screen.name}`;
        const fits = (s: string) => s.length * 6.2 + 8 <= w;
        const text = h < 13 ? '' : fits(full) ? full : fits(tag) ? tag : fits(String(n)) ? String(n) : '';
        return (
          <g key={screen.id}>
            <rect x={rect.x} y={rect.y} width={rect.width} height={rect.height} fill={screen.color} fillOpacity={0.35} stroke={screen.color} vectorEffect="non-scaling-stroke" />
            {text && (
              <text x={rect.x + rect.width / 2} y={rect.y + rect.height / 2} fontSize={font} textAnchor="middle" dominantBaseline="central">
                {text}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
