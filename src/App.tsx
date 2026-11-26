import { useEffect, useRef, useState } from 'react';
import { emptyProject, loadProject, serializeProject } from './core/project';
import { demoProjectWithModel } from './state/demoModel';
import { UNITS, type Unit } from './core/units';
import { newerFile, useStore } from './state/store';
import { NumberInput, TextInput } from './ui/fields';
import { DeliveryView } from './views/DeliveryView';
import { DesignView } from './views/DesignView';
import { ModelView } from './views/ModelView';
import { PatternsView } from './views/PatternsView';
import { ScreensView } from './views/ScreensView';
import { SpecView } from './views/SpecView';

const TABS = [
  { id: 'screens', label: 'Screens' },
  { id: 'design', label: 'Design' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'patterns', label: 'Patterns' },
  { id: 'model', label: '3D' },
  { id: 'spec', label: 'Specs' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function App() {
  const { project, past, future, newer, locked, dispatch } = useStore();
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('screens');
  const fileInput = useRef<HTMLInputElement>(null);
  const { settings } = project;

  // Undo / redo, except while typing (text fields keep their own undo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  const save = () => {
    const url = URL.createObjectURL(new Blob([serializeProject(project)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.trim().replace(/[^\w.-]+/g, '_') || 'project'}.screenspro.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const open = async (file: File | undefined) => {
    if (!file) return;
    try {
      const loaded = loadProject(await file.text());
      dispatch({ type: 'load', project: loaded.project, newer: newerFile(loaded) });
      setError(null);
    } catch (e) {
      setError(`Could not open ${file.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="app">
      <header className="app-head">
        <strong className="brand">ScreensPro</strong>
        <fieldset className="contents" disabled={locked}>
          <TextInput className="project-name" ariaLabel="Project name" value={project.name} onCommit={(name) => dispatch({ type: 'rename', name })} />
        </fieldset>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <button type="button" disabled={!past.length} onClick={() => dispatch({ type: 'undo' })}>
          Undo
        </button>
        <button type="button" disabled={!future.length} onClick={() => dispatch({ type: 'redo' })}>
          Redo
        </button>
        <span className="divider" />
        <button type="button" title="Start an empty project (Undo restores this one)" onClick={() => dispatch({ type: 'load', project: emptyProject() })}>
          New
        </button>
        <button type="button" title="Open a fresh copy of the demo show (Undo restores this one)" onClick={() => dispatch({ type: 'load', project: demoProjectWithModel() })}>
          Demo
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          Open…
        </button>
        <button type="button" className="primary" disabled={locked} title={locked ? 'Saving is off for a file from a newer version' : undefined} onClick={save}>
          Save
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </header>

      {/* Editing controls are off while a newer version's file is open. */}
      <fieldset className="contents" disabled={locked}>
        <div className="settings-bar">
          <label className="inline" title="Default target pixel density, for screens that do not set their own scaling. New design rasters start from it.">
            Default density
            <NumberInput className="short" ariaLabel="Default density" value={settings.density} min={0.001} onCommit={(density) => dispatch({ type: 'settings', patch: { density } })} />
            <span>px per</span>
            <UnitSelect ariaLabel="Density unit" value={settings.unit} onChange={(unit) => dispatch({ type: 'settings', patch: { unit } })} />
          </label>
          <label className="inline">
            <input type="checkbox" checked={settings.roundToEven} onChange={(e) => dispatch({ type: 'settings', patch: { roundToEven: e.target.checked } })} />
            Round to even pixels
          </label>
          <span className="spacer" />
          <label className="inline">
            Show sizes in
            <UnitSelect ariaLabel="Display unit" value={settings.displayUnit} onChange={(displayUnit) => dispatch({ type: 'settings', patch: { displayUnit } })} />
          </label>
        </div>
      </fieldset>

      {error && (
        <div className="banner" role="alert">
          {error}
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setError(null)}>
            ✕
          </button>
        </div>
      )}

      {locked && newer && (
        <div className="banner notice-banner" role="status">
          <span>
            This project was saved by a newer version of ScreensPro{newer.writtenBy ? ` (${newer.writtenBy})` : ''}. It is open read-only, because this version
            may not show everything in it. Reload the page to get the latest version.{past.length ? ' Undo returns to the project you had open.' : ''}
          </span>
        </div>
      )}

      <fieldset className="contents" disabled={locked}>
        {tab === 'screens' ? <ScreensView /> : tab === 'design' ? <DesignView /> : tab === 'delivery' ? <DeliveryView /> : tab === 'patterns' ? <PatternsView /> : tab === 'model' ? <ModelView /> : <SpecView />}
      </fieldset>
    </div>
  );
}

function UnitSelect({ value, onChange, ariaLabel }: { value: Unit; onChange: (unit: Unit) => void; ariaLabel: string }) {
  return (
    <select aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value as Unit)}>
      {UNITS.map((u) => (
        <option key={u}>{u}</option>
      ))}
    </select>
  );
}
