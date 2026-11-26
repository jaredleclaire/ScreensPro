import { useEffect, useMemo, useRef, useState } from 'react';
import { zip } from '../core/zip';
import { ensurePatternFont, PATTERN_FONT } from '../render/font';
import { loadLogoImage } from '../render/logo';
import { buildJobs, renderPng, slug, tooLarge, type JobKind, type JobOptions, type PatternJob } from '../render/jobs';
import { DEFAULT_PATTERN, type PatternOptions } from '../render/pattern';
import { useStore } from '../state/store';
import { download } from '../ui/download';
import { Field, NumberInput } from '../ui/fields';
import { LogoControl } from './LogoControl';

const SECTIONS: { kind: JobKind; title: string; empty: string }[] = [
  { kind: 'native', title: 'Screen - Native', empty: 'Add screens on the Screens tab.' },
  { kind: 'screen-design', title: 'Screen - Design', empty: 'Add screens on the Screens tab.' },
  { kind: 'design', title: 'Design Rasters', empty: 'Create a design raster on the Design tab.' },
  { kind: 'delivery', title: 'Delivery Rasters', empty: 'Create a delivery on the Delivery tab.' },
];

const PATTERN_TOGGLES: { key: Exclude<keyof PatternOptions, 'fontFamily' | 'logo'>; label: string }[] = [
  { key: 'checker', label: 'Tile checker' },
  { key: 'tileNumbers', label: 'Tile numbers' },
  { key: 'guides', label: 'Diagonals, cross and circle' },
  { key: 'border', label: 'Edge outline' },
  { key: 'labels', label: 'Name and sizes' },
  { key: 'coordinates', label: 'Origin mark and (x,y) in rasters' },
];

const DEFAULT_OPTIONS: JobOptions = {
  pattern: { ...DEFAULT_PATTERN, fontFamily: PATTERN_FONT },
  transparent: true,
  version: 1,
  include: { native: true, 'screen-design': true, design: true, delivery: true, matte: false },
};

const OPTIONS_KEY = 'screenspro.patternOptions';
/** Whether the logo is drawn on patterns: 'false' when unticked, otherwise on. */
const SHOW_LOGO_KEY = 'screenspro.patternLogo';

function loadShowLogo(): boolean {
  try {
    return localStorage.getItem(SHOW_LOGO_KEY) !== 'false';
  } catch {
    return true;
  }
}

/**
 * The options as last left, kept in the browser so they survive switching tabs and
 * reloading. Only known switches of the right type are taken from what was saved, so
 * an option added later starts at its default.
 */
function loadOptions(): JobOptions {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return DEFAULT_OPTIONS;
    const o = saved as Record<string, unknown>;
    const flags = <T extends object>(defaults: T, from: unknown): T => {
      const out = { ...defaults };
      if (typeof from === 'object' && from !== null)
        for (const key of Object.keys(defaults) as (keyof T)[]) {
          const v = (from as Record<string, unknown>)[key as string];
          if (typeof defaults[key] === 'boolean' && typeof v === 'boolean') out[key] = v as T[keyof T];
        }
      return out;
    };
    return {
      pattern: flags(DEFAULT_OPTIONS.pattern, o.pattern),
      include: flags(DEFAULT_OPTIONS.include, o.include),
      transparent: typeof o.transparent === 'boolean' ? o.transparent : DEFAULT_OPTIONS.transparent,
      version: typeof o.version === 'number' && Number.isInteger(o.version) && o.version >= 0 ? o.version : DEFAULT_OPTIONS.version,
    };
  } catch {
    return DEFAULT_OPTIONS;
  }
}

export function PatternsView() {
  const { project } = useStore();
  const [options, setOptions] = useState<JobOptions>(loadOptions);
  useEffect(() => {
    try {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
    } catch {
      // Storage full or blocked: the options still work for this visit.
    }
  }, [options]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The logo is decoded once and handed to the pattern code as an image it can draw.
  const { logo } = project;
  const [showLogo, setShowLogo] = useState(loadShowLogo);
  useEffect(() => {
    try {
      localStorage.setItem(SHOW_LOGO_KEY, String(showLogo));
    } catch {
      // Storage full or blocked: the switch still works for this visit.
    }
  }, [showLogo]);
  const [logoImage, setLogoImage] = useState<{ data: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!logo) return;
    let live = true;
    void loadLogoImage(logo).then(
      (image) => live && setLogoImage({ data: logo.data, image }),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [logo]);
  const drawnLogo = useMemo(() => (logo && showLogo && logoImage?.data === logo.data ? { image: logoImage.image, width: logo.width, height: logo.height } : undefined), [logo, showLogo, logoImage]);

  const jobs = useMemo(() => buildJobs(project, { ...options, pattern: { ...options.pattern, logo: drawnLogo } }), [project, options, drawnLogo]);

  // Previews are drawn once the pattern font (and the subsets the screen names need) has loaded.
  const fontText = useMemo(() => project.screens.map((s) => s.name).join(''), [project.screens]);
  const [fontReady, setFontReady] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void ensurePatternFont(fontText).then(() => live && setFontReady(fontText));
    return () => {
      live = false;
    };
  }, [fontText]);
  const exportable = jobs.filter((j) => !tooLarge(j));
  const setInclude = (key: keyof JobOptions['include'], value: boolean) => setOptions({ ...options, include: { ...options.include, [key]: value } });

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const saveOne = (job: PatternJob) =>
    run(`Rendering ${job.title}…`, async () => {
      await ensurePatternFont(fontText);
      download(job.fileName, await renderPng(job), 'image/png');
    });

  const saveAll = () =>
    run('Rendering…', async () => {
      await ensurePatternFont(fontText);
      const files = [];
      for (const [i, job] of exportable.entries()) {
        setBusy(`Rendering ${i + 1} of ${exportable.length}: ${job.title}`);
        // Yield so the progress text paints before the next image blocks the thread.
        await new Promise((r) => setTimeout(r));
        files.push({ name: `${job.kind}/${job.fileName}`, data: await renderPng(job) });
      }
      download(`${slug(project.name)}_patterns_v${String(options.version).padStart(2, '0')}.zip`, zip(files), 'application/zip');
    });

  return (
    <div className="design-view">
      <aside className="side wide" aria-label="Pattern options">
        <div className="side-body">
          <fieldset>
            <legend>Images to make</legend>
            {SECTIONS.map((s) => (
              <label key={s.kind} className="check">
                <input type="checkbox" checked={options.include[s.kind]} onChange={(e) => setInclude(s.kind, e.target.checked)} />
                {s.title}
              </label>
            ))}
            <label className="check">
              <input type="checkbox" checked={options.include.matte} onChange={(e) => setInclude('matte', e.target.checked)} />
              Mattes
            </label>
            <span className="field-hint">A matte is white where a screen is and black elsewhere. One is made for each image ticked above.</span>
          </fieldset>

          <fieldset>
            <legend>Pattern</legend>
            {PATTERN_TOGGLES.map((t) => (
              <label key={t.key} className="check">
                <input type="checkbox" checked={options.pattern[t.key]} onChange={(e) => setOptions({ ...options, pattern: { ...options.pattern, [t.key]: e.target.checked } })} />
                {t.label}
              </label>
            ))}
            <label className="check">
              <input type="checkbox" checked={!!logo && showLogo} disabled={!logo} onChange={(e) => setShowLogo(e.target.checked)} />
              Logo{!logo && ' (upload one below)'}
            </label>
            <label className="check">
              <input type="checkbox" checked={options.transparent} onChange={(e) => setOptions({ ...options, transparent: e.target.checked })} />
              Transparent around screens
            </label>
            <span className="field-hint">Each screen uses its own color, the same in every image, so mappings can be checked by eye.</span>
          </fieldset>

          <LogoControl />

          <Field label="Version" hint="Added to file names, for example _v01.">
            <NumberInput value={options.version} integer min={0} onCommit={(version) => setOptions({ ...options, version })} />
          </Field>

          <button type="button" className="primary" disabled={!exportable.length || !!busy} onClick={saveAll}>
            Download all {exportable.length} as ZIP
          </button>
          {busy && (
            <span className="field-hint" role="status">
              {busy}
            </span>
          )}
        </div>
      </aside>

      <div className="patterns-main">
        {error && (
          <div className="banner" role="alert">
            {error}
            <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setError(null)}>
              ✕
            </button>
          </div>
        )}
        {SECTIONS.filter((s) => options.include[s.kind]).map((s) => {
          const list = jobs.filter((j) => j.kind === s.kind);
          return (
            <section key={s.kind}>
              <h3 className="gallery-heading">
                {s.title} <span className="muted">{list.length}</span>
              </h3>
              {list.length === 0 ? (
                <p className="muted">{s.empty}</p>
              ) : (
                <div className={`patterns ${s.kind}`}>
                  {list.map((job) => (
                    <PatternCard key={job.id} job={job} ready={fontReady === fontText} disabled={!!busy} onSave={() => saveOne(job)} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
        {!SECTIONS.some((s) => options.include[s.kind]) && <p className="empty">Tick at least one kind of image on the left.</p>}
      </div>
    </div>
  );
}

/** Preview box in CSS pixels; matches the card widths in styles.css so text is not shrunk twice. */
const PREVIEW: Record<JobKind, { w: number; h: number }> = { native: { w: 300, h: 190 }, 'screen-design': { w: 300, h: 190 }, design: { w: 620, h: 300 }, delivery: { w: 620, h: 300 } };

function PatternCard({ job, ready, disabled, onSave }: { job: PatternJob; ready: boolean; disabled: boolean; onSave: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const big = tooLarge(job);

  // Draw the same pattern code scaled down, so the preview matches the export.
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || !ready) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = PREVIEW[job.kind];
    const k = Math.min((box.w * dpr) / job.width, (box.h * dpr) / job.height, 1);
    el.width = Math.max(1, Math.round(job.width * k));
    el.height = Math.max(1, Math.round(job.height * k));
    el.style.width = `${el.width / dpr}px`;
    el.style.height = `${el.height / dpr}px`;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, job.width, job.height);
    job.draw(ctx, 1 / k);
  }, [job, ready]);

  return (
    <figure className="pattern-card">
      <div className="pattern-frame">
        <canvas ref={canvas} role="img" aria-label={`Preview of ${job.title}`} />
      </div>
      <figcaption>
        <span className="pattern-title">
          <strong>{job.title}</strong> <span className="muted">{job.detail}</span>
        </span>
        <button type="button" className="download-btn" disabled={disabled || big} title={big ? 'Too large for this browser to render' : `Download ${job.fileName}`} aria-label={big ? undefined : `Download ${job.title} as PNG`} onClick={onSave}>
          {!big && (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 2v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />
            </svg>
          )}
          {big ? 'Too large' : 'PNG'}
        </button>
      </figcaption>
    </figure>
  );
}
