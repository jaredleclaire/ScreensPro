import { describe, expect, it } from 'vitest';
import { isNewerFile, newerFile, reducer } from '../state/store';
import { APP_VERSION, emptyProject, loadProject, migrate, MIGRATIONS, serializeProject, type Migration } from './project';
import { FORMAT_VERSION } from './types';

const files = import.meta.glob<string>('./fixtures/*.screenspro.json', { query: '?raw', import: 'default', eager: true });
const fixtures = Object.entries(files).map(([path, text]) => ({ name: path.split('/').pop()!, text }));

describe('project files from every format version', () => {
  it('has a fixture for the current version', () => {
    expect(fixtures.map((f) => f.name)).toContain(`v${FORMAT_VERSION}.screenspro.json`);
  });

  for (const { name, text } of fixtures) {
    it(`loads ${name}`, () => {
      const loaded = loadProject(text);
      expect(loaded.version).toBe(Number(/^v(\d+)/.exec(name)![1]));
      if (loaded.version === FORMAT_VERSION) {
        // Nothing in a current file is lost or changed by opening and saving it.
        const saved = JSON.parse(serializeProject(loaded.project));
        expect({ ...saved, writtenBy: null }).toEqual({ ...JSON.parse(text), writtenBy: null });
      } else {
        expect(loaded.project).toMatchSnapshot();
      }
    });
  }
});

describe('format versions', () => {
  it('keeps one migration per version step', () => {
    expect(MIGRATIONS).toHaveLength(FORMAT_VERSION - 1);
  });

  it('runs the migrations after the file version, in order', () => {
    const steps: Migration[] = [(r) => ({ ...r, log: [...(r.log as string[]), '1→2'] }), (r) => ({ ...r, log: [...(r.log as string[]), '2→3'] })];
    expect(migrate({ log: [] }, 1, steps).log).toEqual(['1→2', '2→3']);
    expect(migrate({ log: [] }, 2, steps).log).toEqual(['2→3']);
    expect(migrate({ log: [] }, 3, steps).log).toEqual([]);
  });

  it('records the app version that wrote a file', () => {
    const loaded = loadProject(serializeProject(emptyProject()));
    expect(loaded.writtenBy).toBe(APP_VERSION);
    expect(loaded.version).toBe(FORMAT_VERSION);
    // Files from before this was recorded don't say.
    const old = JSON.parse(serializeProject(emptyProject()));
    delete old.writtenBy;
    expect(loadProject(JSON.stringify(old)).writtenBy).toBeNull();
  });

  it('reads what it can of a file from a newer version', () => {
    const raw = { ...JSON.parse(serializeProject(emptyProject('Next year'))), schema: `screenspro/${FORMAT_VERSION + 1}`, writtenBy: '9.0.0', hologram: { on: true } };
    const loaded = loadProject(JSON.stringify(raw));
    expect(loaded).toMatchObject({ version: FORMAT_VERSION + 1, writtenBy: '9.0.0', project: { name: 'Next year' } });
    expect(newerFile(loaded)).not.toBeNull();
    expect(newerFile(loadProject(serializeProject(emptyProject())))).toBeNull();
  });

  it('says to update when a newer file holds something it cannot read', () => {
    const raw = { ...JSON.parse(serializeProject(emptyProject())), schema: `screenspro/${FORMAT_VERSION + 1}`, writtenBy: '9.0.0', screens: [{ kind: 'hologram' }] };
    expect(() => loadProject(JSON.stringify(raw))).toThrow('saved by a newer version of ScreensPro (9.0.0)');
  });

  it('rejects files that are not projects', () => {
    for (const schema of ['other', 'screenspro', 'screenspro/0', 'screenspro/x', 7]) {
      expect(() => loadProject(JSON.stringify({ ...emptyProject(), schema }))).toThrow('not a ScreensPro project');
    }
  });
});

describe('a file from a newer version, once open', () => {
  const start = () => ({ project: emptyProject('Mine'), past: [], future: [], newer: null });
  const newer = emptyProject('From the future');
  const opened = () => reducer(start(), { type: 'load', project: newer, newer: { project: newer, version: FORMAT_VERSION + 1, writtenBy: '9.0.0' } });

  it('cannot be edited', () => {
    const s = opened();
    expect(isNewerFile(s)).toBe(true);
    expect(reducer(s, { type: 'rename', name: 'Changed' })).toBe(s);
  });

  it('gives way to undo, and is locked again on redo', () => {
    const back = reducer(opened(), { type: 'undo' });
    expect(back.project.name).toBe('Mine');
    expect(isNewerFile(back)).toBe(false);
    expect(reducer(back, { type: 'rename', name: 'Changed' }).project.name).toBe('Changed');
    expect(isNewerFile(reducer(back, { type: 'redo' }))).toBe(true);
  });

  it('is replaced by opening another project', () => {
    const s = reducer(opened(), { type: 'load', project: emptyProject() });
    expect(isNewerFile(s)).toBe(false);
    expect(s.newer).toBeNull();
  });
});
