import { useEffect, useRef, useState } from 'react';
import { newId } from '../core/project';
import { issueRevision, nextRevisionLabel, pendingChanges, revisionStatus } from '../core/revisions';
import { encodeBase64, modelBytes } from '../core/scene';
import { blockPrints, FIELD_HINTS, moveItem, newSpecSheet, textBlock } from '../core/spec';
import type { Project, Screen, ScreenListLayout, SpecBlock, SpecRevision, SpecSheet } from '../core/types';
import { screenThumbs } from '../render/thumbs';
import { useStore } from '../state/store';
import { download, fileStem } from '../ui/download';
import { Field, TextArea, TextInput } from '../ui/fields';
import { readGlb } from '../viewer/viewer.js';
import { LogoControl } from './LogoControl';
import { sheetScene, SpecDocument, type TextBlock } from './SpecDocument';

const TEMPLATE_PARTS: { key: keyof SpecSheet['show']; label: string }[] = [
  { key: 'deliveryDiagram', label: 'Delivery raster diagram' },
  { key: 'pixelMap', label: 'Pixel map' },
];

const SCREEN_LAYOUTS: { value: ScreenListLayout; label: string }[] = [
  { value: 'table', label: 'Table' },
  { value: 'gallery', label: 'Gallery with test patterns' },
  { value: 'both', label: 'Gallery, then table' },
];

/** Whether the sheet shows the gallery of screens, which is what needs pattern thumbnails. */
const hasGallery = (sheet: SpecSheet | null) => !!sheet?.blocks.some((b) => b.kind === 'screens' && (b.layout ?? 'table') !== 'table');

/** Pattern thumbnails for the screens, redrawn when any of them changes. Empty until drawn, and while `on` is false. */
function useScreenThumbs(screens: Screen[], on: boolean): Record<string, string> {
  const key = on ? JSON.stringify(screens) : '';
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!key) return;
    let live = true;
    void screenThumbs(JSON.parse(key)).then((t) => live && setThumbs(t));
    return () => {
      live = false;
    };
  }, [key]);
  return thumbs;
}

const KIND_NAME: Record<SpecBlock['kind'], string> = { text: 'Text', screens: 'Screen list', viewer: '3D view', designs: 'Design rasters', templates: 'Delivery rasters', revisions: 'Revisions' };

export function SpecView() {
  const { project, dispatch } = useStore();
  const [sheetId, setSheetId] = useState<string | null>(null);

  const sheet = project.specSheets.find((s) => s.id === sheetId) ?? project.specSheets[0] ?? null;
  const gallery = hasGallery(sheet);
  const inUse = sheet && gallery ? sheetScene(project, sheet).rows.map((r) => r.screen) : [];
  const thumbs = useScreenThumbs(inUse, gallery);

  const create = () => {
    const titles = new Set(project.specSheets.map((s) => s.title));
    let title = 'Content Delivery Specification';
    for (let n = 2; titles.has(title); n++) title = `Content Delivery Specification ${n}`;
    const next = newSpecSheet(title, sheet?.deliveryIds ?? project.deliveries.map((d) => d.id));
    dispatch({ type: 'saveSheet', sheet: next });
    setSheetId(next.id);
  };

  if (!project.deliveries.length) {
    return (
      <div className="empty-state">
        <h2>Spec sheets describe deliveries</h2>
        <p>Create a delivery on the Delivery tab first. A spec sheet then documents the show, its screens, design rasters and delivery rasters for whoever is making the content.</p>
      </div>
    );
  }
  if (!sheet) {
    return (
      <div className="empty-state">
        <h2>No spec sheets yet</h2>
        <p>A spec sheet is a printable document: the show, the screens in use, the design and delivery rasters with their pixel maps, and the format and delivery requirements you add.</p>
        <button type="button" className="primary" onClick={create}>
          Create spec sheet
        </button>
      </div>
    );
  }

  const save = (patch: Partial<SpecSheet>) => dispatch({ type: 'saveSheet', sheet: { ...sheet, ...patch } });
  const setBlock = (id: string, patch: Partial<TextBlock>) => save({ blocks: sheet.blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as SpecBlock) : b)) });
  const addBlock = (block: SpecBlock) => save({ blocks: [...sheet.blocks, block] });
  const has = (kind: SpecBlock['kind']) => sheet.blocks.some((b) => b.kind === kind);
  const toggleDelivery = (id: string, on: boolean) => {
    const chosen = new Set(sheet.deliveryIds);
    if (on) chosen.add(id);
    else chosen.delete(id);
    // Print order follows the Delivery tab.
    save({ deliveryIds: project.deliveries.filter((d) => chosen.has(d.id)).map((d) => d.id) });
  };

  const { scene, unplaced } = sheetScene(project, sheet);
  const exportHtml = async () => {
    // Loaded on demand: the static renderer is only needed for exports.
    const { specHtml } = await import('./exportSpec');
    // The file is named for the revision it holds, so issued copies do not overwrite each other.
    download(`${fileStem([sheet.title, revisionStatus(project, sheet)?.name].filter(Boolean).join(' '), 'content-spec')}.html`, specHtml(project, sheet, gallery ? await screenThumbs(inUse) : {}), 'text/html');
  };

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

          <LogoControl />

          <fieldset>
            <legend>Deliveries covered</legend>
            {project.deliveries.map((d) => {
              const on = sheet.deliveryIds.includes(d.id);
              return (
                <label key={d.id} className="check">
                  <input type="checkbox" checked={on} disabled={on && sheet.deliveryIds.length === 1} onChange={(e) => toggleDelivery(d.id, e.target.checked)} />
                  {d.name}
                </label>
              );
            })}
          </fieldset>

          <span className="field-hint">Sections print in this order. Text sections with nothing filled in are left out.</span>
          {sheet.blocks.map((b, i) => (
            <details key={b.id} className="block-editor">
              <summary>
                <span className="block-title">{b.title || 'Untitled'}</span>
                <span className="block-kind">{b.kind === 'text' && !blockPrints(b) ? 'empty' : KIND_NAME[b.kind]}</span>
              </summary>
              <div className="block-body">
                <div className="block-row">
                  <TextInput ariaLabel="Section title" placeholder="Section title" value={b.title} onCommit={(title) => setBlock(b.id, { title })} />
                  <button type="button" className="icon-btn" aria-label={`Move ${b.title || 'section'} up`} disabled={i === 0} onClick={() => save({ blocks: moveItem(sheet.blocks, i, -1) })}>
                    ↑
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Move ${b.title || 'section'} down`} disabled={i === sheet.blocks.length - 1} onClick={() => save({ blocks: moveItem(sheet.blocks, i, 1) })}>
                    ↓
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Remove ${b.title || 'section'}`} onClick={() => save({ blocks: sheet.blocks.filter((x) => x.id !== b.id) })}>
                    ✕
                  </button>
                </div>
                {b.kind === 'text' && <TextBlockEditor block={b} onChange={(patch) => setBlock(b.id, patch)} />}
                {b.kind === 'screens' && (
                  <>
                    <Field label="Show as">
                      <select value={b.layout ?? 'table'} onChange={(e) => save({ blocks: sheet.blocks.map((x) => (x.id === b.id ? { ...b, layout: e.target.value as ScreenListLayout } : x)) })}>
                        {SCREEN_LAYOUTS.map((l) => (
                          <option key={l.value} value={l.value}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <span className="field-hint">Lists every screen the chosen deliveries use, from the Screens tab. The gallery draws each screen's test pattern, all at the same physical scale.</span>
                  </>
                )}
                {b.kind === 'viewer' && (
                  <>
                    <SetModelControl />
                    <span className="field-hint">
                      {scene.model
                        ? 'Shows the set model as exported. '
                        : scene.screens.length
                          ? `No set model, so this shows ${scene.screens.length} placed ${scene.screens.length === 1 ? 'screen' : 'screens'} as rectangles${unplaced ? `; ${unplaced} without a position ${unplaced === 1 ? 'is' : 'are'} left out` : ''}. `
                          : 'With no set model and no screen positions, this section is left out. '}
                      It is interactive in the HTML export and a still image in print.
                    </span>
                  </>
                )}
                {b.kind === 'designs' && <span className="field-hint">Shows each design raster the chosen deliveries are packed from, once, with every screen in it.</span>}
                {b.kind === 'revisions' && <span className="field-hint">Lists each issued revision and what changed in it, newest first. It is left out until a revision is issued; issue one under Revisions below.</span>}
                {b.kind === 'templates' &&
                  TEMPLATE_PARTS.map((part) => (
                    <label key={part.key} className="check">
                      <input type="checkbox" checked={sheet.show[part.key]} onChange={(e) => save({ show: { ...sheet.show, [part.key]: e.target.checked } })} />
                      {part.label}
                    </label>
                  ))}
              </div>
            </details>
          ))}
          <div className="block-add">
            <button type="button" onClick={() => addBlock(textBlock('New Section'))}>
              Add text section
            </button>
            {!has('screens') && (
              <button type="button" onClick={() => addBlock({ id: newId(), kind: 'screens', title: 'Screens' })}>
                Add screen list
              </button>
            )}
            {!has('viewer') && (
              <button type="button" onClick={() => addBlock({ id: newId(), kind: 'viewer', title: '3D View' })}>
                Add 3D view
              </button>
            )}
            {!has('designs') && (
              <button type="button" onClick={() => addBlock({ id: newId(), kind: 'designs', title: 'Design Rasters' })}>
                Add design rasters
              </button>
            )}
            {!has('templates') && (
              <button type="button" onClick={() => addBlock({ id: newId(), kind: 'templates', title: 'Delivery Rasters' })}>
                Add delivery rasters
              </button>
            )}
            {!has('revisions') && (
              <button type="button" onClick={() => addBlock({ id: newId(), kind: 'revisions', title: 'Revisions' })}>
                Add revisions
              </button>
            )}
          </div>

          <RevisionsEditor project={project} sheet={sheet} onChange={(revisions) => save({ revisions })} onIssue={() => dispatch({ type: 'saveSheet', sheet: issueRevision(project, sheet, today()) })} />

          <div className="block-add">
            <button type="button" className="primary" onClick={exportHtml}>
              Export as HTML
            </button>
            <button type="button" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>
          <span className="field-hint">The HTML export is one file with nothing to host: it opens offline in any browser and keeps the 3D view interactive.</span>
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
        <SpecDocument project={project} sheet={sheet} thumbs={thumbs} />
      </div>
    </div>
  );
}

const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Issue the sheet as a revision, see what has changed since the last one, and edit what was recorded. */
function RevisionsEditor({ project, sheet, onChange, onIssue }: { project: Project; sheet: SpecSheet; onChange: (revisions: SpecRevision[]) => void; onIssue: () => void }) {
  const { revisions } = sheet;
  const latest = revisions.at(-1);
  const pending = pendingChanges(project, sheet);
  const set = (id: string, patch: Partial<SpecRevision>) => onChange(revisions.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <fieldset>
      <legend>Revisions</legend>
      {!latest && <span className="field-hint">Issue a revision when you send the sheet out. From then on, everything you change is listed here and goes into the next revision's change list.</span>}
      {latest && pending && (
        <>
          <span className="field-hint">{pending.length ? `${pending.length} ${pending.length === 1 ? 'change' : 'changes'} since ${latest.label}. Until issued, the sheet prints as a draft.` : `No changes since ${latest.label}.`}</span>
          {pending.length > 0 && (
            <ul className="pending-changes">
              {pending.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="block-add">
        <button type="button" className={!latest || pending?.length ? 'primary' : undefined} onClick={onIssue}>
          Issue {nextRevisionLabel(revisions)}
        </button>
      </div>
      {[...revisions].reverse().map((r) => (
        <details key={r.id} className="block-editor">
          <summary>
            <span className="block-title">{r.label || 'Unnamed'}</span>
            <span className="block-kind">{r.date}</span>
          </summary>
          <div className="block-body">
            <div className="block-row revision-row">
              <TextInput ariaLabel="Revision label" placeholder="Label" value={r.label} onCommit={(label) => set(r.id, { label })} />
              <TextInput ariaLabel={`${r.label} date`} placeholder="Date" value={r.date} onCommit={(date) => set(r.id, { date })} />
              <button type="button" className="icon-btn" aria-label={`Remove ${r.label}`} onClick={() => onChange(revisions.filter((x) => x.id !== r.id))}>
                ✕
              </button>
            </div>
            <TextArea
              ariaLabel={`${r.label} changes`}
              rows={Math.min(10, Math.max(3, r.changes.length + 1))}
              value={r.changes.join('\n')}
              onCommit={(text) => set(r.id, { changes: text.split('\n').map((l) => l.trim()).filter(Boolean) })}
            />
            <span className="field-hint">One change per line. Edit freely: this is what prints.</span>
          </div>
        </details>
      ))}
    </fieldset>
  );
}

const mb = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`);

/** Import, replace or remove the project's set model. */
function SetModelControl() {
  const { project, dispatch } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const { model } = project;

  const load = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { stats } = readGlb(bytes);
      dispatch({ type: 'setModel', model: { name: file.name, data: encodeBase64(bytes), ...stats } });
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The file could not be read.');
    }
  };

  return (
    <fieldset>
      <legend>Set model</legend>
      {model ? (
        <span>
          <strong>{model.name}</strong>
          <br />
          {mb(modelBytes(model))} · {model.meshes.toLocaleString()} {model.meshes === 1 ? 'mesh' : 'meshes'} · {model.triangles.toLocaleString()} triangles · {model.textures} {model.textures === 1 ? 'texture' : 'textures'}
        </span>
      ) : (
        <span className="field-hint">A .glb exported from Blender with its materials and textures. Turn compression off in the export settings.</span>
      )}
      {model && <span className="field-hint">Shared by every sheet in this project. It adds about {mb(model.data.length)} to the project file and to each HTML export.</span>}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
      <input
        ref={input}
        type="file"
        accept=".glb,model/gltf-binary"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) load(file);
          e.target.value = '';
        }}
      />
      <div className="block-add">
        <button type="button" onClick={() => input.current?.click()}>
          {model ? 'Replace…' : 'Import .glb…'}
        </button>
        {model && (
          <button type="button" onClick={() => dispatch({ type: 'setModel', model: null })}>
            Remove
          </button>
        )}
      </div>
    </fieldset>
  );
}

function TextBlockEditor({ block, onChange }: { block: TextBlock; onChange: (patch: Partial<TextBlock>) => void }) {
  const { fields } = block;
  const setField = (i: number, patch: Partial<TextBlock['fields'][number]>) => onChange({ fields: fields.map((f, k) => (k === i ? { ...f, ...patch } : f)) });
  return (
    <>
      {fields.map((f, i) => (
        <div key={i} className="field-row">
          <TextInput ariaLabel={`Row ${i + 1} label`} placeholder="Label" value={f.label} onCommit={(label) => setField(i, { label })} />
          <TextInput ariaLabel={`${f.label || `Row ${i + 1}`} value`} placeholder={FIELD_HINTS[f.label] ?? 'Value'} value={f.value} onCommit={(value) => setField(i, { value })} />
          <button type="button" className="icon-btn" aria-label={`Move ${f.label || 'row'} up`} disabled={i === 0} onClick={() => onChange({ fields: moveItem(fields, i, -1) })}>
            ↑
          </button>
          <button type="button" className="icon-btn" aria-label={`Move ${f.label || 'row'} down`} disabled={i === fields.length - 1} onClick={() => onChange({ fields: moveItem(fields, i, 1) })}>
            ↓
          </button>
          <button type="button" className="icon-btn" aria-label={`Remove ${f.label || 'row'}`} onClick={() => onChange({ fields: fields.filter((_, k) => k !== i) })}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange({ fields: [...fields, { label: '', value: '' }] })}>
        Add row
      </button>
      <TextArea ariaLabel={`${block.title || 'Section'} text`} value={block.body} rows={5} onCommit={(body) => onChange({ body })} />
    </>
  );
}

