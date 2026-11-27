import { followsContext } from '../core/scale';
import { layoutDelivery, type DeliveryLayout } from '../core/delivery';
import type { Rect } from '../core/design';
import { revisionStatus, type RevisionStatus } from '../core/revisions';
import { sceneFor } from '../core/scene';
import { projectSurfaces, viewerSurfaces } from '../core/surfaces';
import { formatAspect, KIND_LABEL, nativeRes, pitchMm, sizeMm } from '../core/screen';
import { blockPrints, designSections, filledFields, linkify, screensInUse, specFacts, type DesignSection } from '../core/spec';
import type { Delivery, DesignRaster, Project, Screen, ScreenListLayout, Size, SpecBlock, SpecRevision, SpecSheet } from '../core/types';
import type { ViewerScene } from '../viewer/viewer.js';
import { coordText, OriginMark } from './OriginMark';
import { fmtRes, fmtSize } from './rows';
import { TileGaps } from './TileGaps';
import { Viewer3D } from './Viewer3D';

export type TextBlock = Extract<SpecBlock, { kind: 'text' }>;

/** A delivery the sheet documents. `layout` is null while the delivery has no screens. */
export interface Template {
  delivery: Delivery;
  raster: DesignRaster;
  layout: DeliveryLayout | null;
}

export function sheetTemplates(project: Project, sheet: SpecSheet): Template[] {
  return sheet.deliveryIds.flatMap((id) => {
    const delivery = project.deliveries.find((d) => d.id === id);
    const raster = delivery && project.designRasters.find((r) => r.id === delivery.designRasterId);
    return delivery && raster ? [{ delivery, raster, layout: layoutDelivery(project, delivery) }] : [];
  });
}

/**
 * Screens the sheet's templates use, and the 3D scene: the set model, or else the screens
 * in use that have a position. `patterns` are native test patterns by screen id, for the
 * model's surfaces that show a screen; the set model is the whole set, so every such
 * surface shows its pattern, whether or not the sheet covers that screen.
 */
export function sheetScene(project: Project, sheet: SpecSheet, patterns: Record<string, string> = {}) {
  const templates = sheetTemplates(project, sheet);
  const rows = screensInUse(templates.flatMap((t) => (t.layout ? [{ name: t.delivery.name, layout: t.layout }] : [])));
  const { scene, unplaced } = sceneFor(rows.map((r) => r.screen), project.model, project.camera);
  const surfaces = scene.model ? viewerSurfaces(projectSurfaces(project.model, project.screens), patterns) : [];
  return { templates, rows, unplaced, scene: surfaces.length ? { ...scene, surfaces } : scene };
}

/** A CSS string literal. Everything but letters, digits and spaces is written as an escape, so no text can end the string or the style element. */
const cssString = (s: string) => `"${s.replace(/[^A-Za-z0-9 ]/gu, (c) => `\\${c.codePointAt(0)!.toString(16)} `)}"`;

/**
 * Footer for every printed page: what the document is and which revision, and the page number.
 * Browsers that do not draw page margin boxes ignore it.
 */
export function pageFooterCss(text: string): string {
  const box = 'font: 9px system-ui, sans-serif; color: #5b6472;';
  return `@media print { @page { @bottom-left { content: ${cssString(text)}; ${box} } @bottom-right { content: "Page " counter(page) " of " counter(pages); ${box} } } }`;
}

/**
 * The printed page. Rendered live in the app and to static markup for the HTML export,
 * so it must not depend on the store or on anything outside sheet.css.
 *
 * `thumbs` are the screens' test patterns as data URLs, by screen id, for the gallery
 * of screens. They are drawn on a canvas, so the caller makes them; a screen without
 * one is shown as a plain block of its color. `patterns` are the native test patterns
 * the set model's surfaces show, likewise by screen id.
 */
export function SpecDocument({ project, sheet, thumbs = {}, patterns = {} }: { project: Project; sheet: SpecSheet; thumbs?: Record<string, string>; patterns?: Record<string, string> }) {
  const { templates, rows, scene, unplaced } = sheetScene(project, sheet, patterns);
  const designs = designSections(project, templates);
  const status = revisionStatus(project, sheet);
  const prints = (b: SpecBlock) => blockPrints(b) && (b.kind !== 'viewer' || scene.screens.length > 0 || !!scene.model) && (b.kind !== 'revisions' || !!status);
  return (
        <article className="sheet">
          <style dangerouslySetInnerHTML={{ __html: pageFooterCss([project.name, sheet.title, status?.name, !status?.draft && status?.detail].filter(Boolean).join(' · ')) }} />
          <header className="sheet-head">
            <div className="sheet-title">
              <p className="sheet-project">{project.name}</p>
              <h1>{sheet.title}</h1>
              {status && (
                <p className="sheet-rev">
                  <strong>{status.name}</strong>
                  {status.detail && ` · ${status.detail}`}
                </p>
              )}
            </div>
            {project.logo && <img className={project.logo.onDark ? 'sheet-logo on-dark' : 'sheet-logo'} src={project.logo.data} alt="" />}
          </header>

          {sheet.blocks.filter(prints).map((b) => (
            <section key={b.id}>
              {b.kind === 'text' && <TextSection block={b} />}
              {b.kind === 'screens' && <ScreensSection title={b.title} layout={b.layout ?? 'table'} thumbs={thumbs} rows={rows} showUse={templates.length > 1} unit={project.settings.displayUnit} />}
              {b.kind === 'viewer' && <ViewerSection title={b.title} scene={scene} unplaced={unplaced} />}
              {b.kind === 'designs' && <DesignsSection title={b.title} designs={designs} showUse={templates.length > 1} />}
              {b.kind === 'revisions' && <RevisionsSection title={b.title} revisions={sheet.revisions} draft={status?.draft ? status : null} />}
              {b.kind === 'templates' && <TemplatesSection title={b.title} templates={templates} designs={designs} show={sheet.show} />}
            </section>
          ))}
        </article>
  );
}

function ViewerSection({ title, scene, unplaced }: { title: string; scene: ViewerScene; unplaced: number }) {
  return (
    <>
      <h2>
        {title} {!scene.model && <span>1 m floor grid</span>}
      </h2>
      <Viewer3D scene={scene} />
      <p className="sheet-caption">
        <span className="viewer-help">Drag to orbit, shift-drag to pan, pinch or ctrl-scroll to zoom. </span>
        {unplaced > 0 && `${unplaced} ${unplaced === 1 ? 'screen has' : 'screens have'} no position and ${unplaced === 1 ? 'is' : 'are'} not shown.`}
      </p>
    </>
  );
}

/** Text with any web addresses in it made into links. They open in a new tab, so a click never replaces the sheet. */
function Linked({ text }: { text: string }) {
  return (
    <>
      {linkify(text).map((run, i) =>
        run.href ? (
          <a key={i} href={run.href} target="_blank" rel="noopener noreferrer">
            {run.text}
          </a>
        ) : (
          run.text
        ),
      )}
    </>
  );
}

function Facts({ rows }: { rows: { label: string; value: string }[] }) {
  if (!rows.length) return null;
  return (
    <dl className="sheet-facts">
      {rows.map((f, i) => (
        <div key={i}>
          <dt>{f.label}</dt>
          <dd>
            <Linked text={f.value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function TextSection({ block }: { block: TextBlock }) {
  return (
    <>
      <h2>{block.title}</h2>
      <Facts rows={filledFields(block.fields)} />
      {block.body.trim() && (
        <p className="sheet-notes">
          <Linked text={block.body} />
        </p>
      )}
    </>
  );
}

const CARD_W = 200;
const CARD_H = 104;

/** A card per screen with its test pattern. Every screen is drawn at the same physical scale, so relative sizes read at a glance. */
function ScreenCards({ rows, thumbs, showUse, unit }: { rows: ReturnType<typeof screensInUse>; thumbs: Record<string, string>; showUse: boolean; unit: Project['settings']['displayUnit'] }) {
  const sizes = rows.map((r) => sizeMm(r.screen));
  const pxPerMm = Math.min(CARD_W / Math.max(1, ...sizes.map((s) => s.width)), CARD_H / Math.max(1, ...sizes.map((s) => s.height)));
  return (
    <div className="screen-cards">
      {rows.map(({ screen, usedIn }, i) => {
        const width = Math.max(3, Math.round(sizes[i].width * pxPerMm));
        const height = Math.max(3, Math.round(sizes[i].height * pxPerMm));
        const native = nativeRes(screen);
        return (
          <figure key={screen.id} className="screen-card">
            <div className="screen-art">
              {thumbs[screen.id] ? <img src={thumbs[screen.id]} alt={`Test pattern for ${screen.name}`} width={width} height={height} /> : <span style={{ width, height, background: screen.color }} />}
            </div>
            <figcaption>
              <strong>
                <span className="swatch" style={{ background: screen.color }} />
                {screen.name}
              </strong>
              <span>
                {KIND_LABEL[screen.kind]} · {fmtRes(native)} · {formatAspect(native)}
              </span>
              <span>
                {fmtSize(sizes[i], unit)} · {pitchMm(screen).toFixed(2)} mm pitch
              </span>
              {showUse && <span>{usedIn.join(', ')}</span>}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

function ScreensSection({ title, layout, thumbs, rows, showUse, unit }: { title: string; layout: ScreenListLayout; thumbs: Record<string, string>; rows: ReturnType<typeof screensInUse>; showUse: boolean; unit: Project['settings']['displayUnit'] }) {
  return (
    <>
      <h2>
        {title} <span>{rows.length} in use</span>
      </h2>
      {layout !== 'table' && <ScreenCards rows={rows} thumbs={thumbs} showUse={showUse} unit={unit} />}
      {layout !== 'gallery' && <ScreenTable rows={rows} showUse={showUse} unit={unit} />}
    </>
  );
}

function ScreenTable({ rows, showUse, unit }: { rows: ReturnType<typeof screensInUse>; showUse: boolean; unit: Project['settings']['displayUnit'] }) {
  return (
      <table>
        <thead>
          <tr>
            <th>Screen</th>
            <th>Type</th>
            <th className="num">Native</th>
            <th className="num">Aspect</th>
            <th className="num">Physical Size</th>
            <th className="num">Pitch</th>
            {showUse && <th>Deliveries</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ screen, usedIn }) => (
            <tr key={screen.id}>
              <td>
                <span className="swatch" style={{ background: screen.color }} />
                {screen.name}
              </td>
              <td>{KIND_LABEL[screen.kind]}</td>
              <td className="num">{fmtRes(nativeRes(screen))}</td>
              <td className="num">{formatAspect(nativeRes(screen))}</td>
              <td className="num">{fmtSize(sizeMm(screen), unit)}</td>
              <td className="num">{pitchMm(screen).toFixed(2)} mm</td>
              {showUse && <td>{usedIn.join(', ')}</td>}
            </tr>
          ))}
        </tbody>
      </table>
  );
}

/** Issued revisions, newest first, each with what changed. Changes not yet issued are listed above them as a draft. */
function RevisionsSection({ title, revisions, draft }: { title: string; revisions: SpecRevision[]; draft: RevisionStatus | null }) {
  const row = (key: string, label: string, date: string, changes: string[]) => (
    <tr key={key}>
      <td className="rev-label">{label}</td>
      <td className="rev-date">{date}</td>
      <td>
        {changes.length ? (
          <ul className="rev-changes">
            {changes.map((c, i) => (
              <li key={i}>
                <Linked text={c} />
              </li>
            ))}
          </ul>
        ) : (
          '—'
        )}
      </td>
    </tr>
  );
  return (
    <>
      <h2>{title}</h2>
      <table className="rev-table">
        <thead>
          <tr>
            <th>Revision</th>
            <th>Date</th>
            <th>Changes</th>
          </tr>
        </thead>
        <tbody>
          {draft && row('draft', draft.name, 'Not issued', draft.pending)}
          {[...revisions].reverse().map((r) => row(r.id, r.label, r.date, r.changes))}
        </tbody>
      </table>
    </>
  );
}

/** Each design raster once, in full: the layout content is made in. */
function DesignsSection({ title, designs, showUse }: { title: string; designs: DesignSection[]; showUse: boolean }) {
  return (
    <>
      <h2>{title}</h2>
      {designs.map(({ raster, size, placed, numbers, usedIn }) => (
        <div key={raster.id} className="sheet-template">
          <h3>
            {raster.name} <span>{fmtRes(size)}</span>
          </h3>
          <Facts
            rows={[
              { label: 'Design Raster', value: `${size.width} × ${size.height} px · ${formatAspect(size)}` },
              { label: 'Pixel Density', value: `${raster.density} px/${raster.unit}` },
              { label: 'Screens', value: String(placed.length) },
            ]}
          />
          {placed.length === 0 ? (
            <p className="sheet-caption">This design raster has no screens yet.</p>
          ) : (
            <>
              <div className="keep">
                <Diagram size={size} items={placed.map((p) => ({ n: numbers.get(p.id)!, screen: p.screen, rect: p, rotated: false }))} />
                <p className="sheet-caption">
                  {placed.every((p) => followsContext(p.entry.scale ?? p.screen.scale))
                    ? `Screens are shown at ${raster.density} px/${raster.unit}, so each takes up its true share of the picture.`
                    : `Screens are shown at ${raster.density} px/${raster.unit} unless they set their own scaling. The table gives each screen's size in this raster.`}
                </p>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Screen</th>
                    <th className="num">X</th>
                    <th className="num">Y</th>
                    <th className="num">W</th>
                    <th className="num">H</th>
                    {showUse && <th>Delivered In</th>}
                  </tr>
                </thead>
                <tbody>
                  {placed.map((p) => (
                    <tr key={p.id}>
                      <td>{numbers.get(p.id)}</td>
                      <td>
                        <span className="swatch" style={{ background: p.screen.color }} />
                        {p.screen.name}
                      </td>
                      <td className="num">{p.x}</td>
                      <td className="num">{p.y}</td>
                      <td className="num">{p.width}</td>
                      <td className="num">{p.height}</td>
                      {showUse && <td>{usedIn.get(p.id)!.join(', ') || '—'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      ))}
    </>
  );
}

/** Each delivery: the packed raster files are delivered in, and where every screen lands in it. */
function TemplatesSection({ title, templates, designs, show }: { title: string; templates: Template[]; designs: DesignSection[]; show: SpecSheet['show'] }) {
  return (
    <>
      <h2>{title}</h2>
      {templates.length > 1 && (
        <table>
          <thead>
            <tr>
              <th>Delivery</th>
              <th>Design Raster</th>
              <th className="num">Delivery Raster</th>
              <th className="num">Aspect</th>
              <th className="num">Screens</th>
            </tr>
          </thead>
          <tbody>
            {templates.map(({ delivery, raster, layout }) => (
              <tr key={delivery.id}>
                <td>{delivery.name}</td>
                <td>{raster.name}</td>
                <td className="num">{layout ? fmtRes(layout.size) : '—'}</td>
                <td className="num">{layout ? formatAspect(layout.size) : '—'}</td>
                <td className="num">{layout ? layout.regions.length : 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {templates.map(({ delivery, raster, layout }) => {
        // Screens keep the numbers they have in their design raster.
        const numbers = designs.find((d) => d.raster.id === raster.id)?.numbers ?? new Map<string, number>();
        const hasScreens = layout && layout.regions.length > 0;
        return (
          <div key={delivery.id} className="sheet-template">
            <h3>
              {delivery.name} {hasScreens && <span>{fmtRes(layout.size)}</span>}
            </h3>
            {!hasScreens && <p className="sheet-caption">This delivery has no screens yet.</p>}
            {hasScreens && (
              <>
                <Facts rows={specFacts(layout, delivery)} />
                {show.deliveryDiagram && (
                  <div className="keep">
                    <Diagram size={layout.size} items={layout.regions.map((r) => ({ n: numbers.get(r.id) ?? 0, screen: r.screen, rect: r.dst, rotated: r.rotated }))} />
                    {layout.regions.some((r) => r.rotated) && <p className="sheet-caption">↻ marks screens turned 90° clockwise: the top of the screen runs down the right-hand side of its region.</p>}
                  </div>
                )}
                {show.pixelMap && <PixelMapTable layout={layout} numbers={numbers} />}
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

function PixelMapTable({ layout, numbers }: { layout: DeliveryLayout; numbers: Map<string, number> }) {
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
      <h4>Pixel Map</h4>
      <table className="pixel-table">
        <thead>
          <tr>
            <th rowSpan={2}>#</th>
            <th rowSpan={2}>Screen</th>
            <th colSpan={4} className="group">
              In Design Raster
            </th>
            <th colSpan={4} className="group">
              In Delivery Raster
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
              <td>{numbers.get(r.id) ?? i + 1}</td>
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

/**
 * Raster outline with numbered screens. Names are added where they fit; the tables carry the rest.
 * Each screen has a mark on its origin (top-left corner) and, where there is room, its (x,y) position.
 */
function Diagram({ size, items }: { size: Size; items: { n: number; screen: Screen; rect: Rect; rotated: boolean }[] }) {
  const k = Math.min(DIAGRAM_W / size.width, DIAGRAM_H / size.height);
  const font = 11 / k;
  const small = 8 / k;
  return (
    <>
    <svg className="sheet-diagram" width={size.width * k} height={size.height * k} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label="Raster layout with numbered screens">
      <rect className="diagram-bg" width={size.width} height={size.height} vectorEffect="non-scaling-stroke" />
      {items.map(({ n, screen, rect, rotated }) => {
        const w = rect.width * k;
        const h = rect.height * k;
        const tag = `${n}${rotated ? ' ↻' : ''}`;
        const full = `${tag}  ${screen.name}`;
        const fits = (s: string) => s.length * 6.2 + 8 <= w;
        const text = h < 13 ? '' : fits(full) ? full : fits(tag) ? tag : fits(String(n)) ? String(n) : '';
        // Coordinates sit in the top-left corner, clear of the centered label.
        const coord = coordText(rect.x, rect.y);
        const showCoord = h >= 34 && coord.length * 4.9 + 12 <= w;
        return (
          <g key={screen.id}>
            <rect x={rect.x} y={rect.y} width={rect.width} height={rect.height} fill={screen.color} fillOpacity={0.35} stroke={screen.color} vectorEffect="non-scaling-stroke" />
            <TileGaps screen={screen} rect={rect} rotated={rotated} fill="#f3f4f6" />
            {text && (
              <text x={rect.x + rect.width / 2} y={rect.y + rect.height / 2} fontSize={font} textAnchor="middle" dominantBaseline="central">
                {text}
              </text>
            )}
            {showCoord && (
              <text className="diagram-coord" x={rect.x + 6 / k} y={rect.y + 11 / k} fontSize={small}>
                {coord}
              </text>
            )}
            <OriginMark x={rect.x} y={rect.y} k={k * 1.4} />
          </g>
        );
      })}
    </svg>
    <p className="sheet-caption">Each screen is marked at its origin. (x,y) is its top-left corner, in pixels from the top-left corner of the raster.</p>
    </>
  );
}
