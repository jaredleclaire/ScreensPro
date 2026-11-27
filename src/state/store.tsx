import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { loadProject, serializeProject } from '../core/project';
import { keepDeliveries } from '../core/spec';
import { FORMAT_VERSION, type Delivery, DesignRaster, Logo, Project, ProjectSettings, Screen, SetModel, SpecSheet, ViewCamera } from '../core/types';
import { DEMO_MODEL, demoModelData, demoProjectWithModel, isDemoModelWaiting } from './demoModel';
import { loadModelData, saveModelData } from './modelStore';

const STORAGE_KEY = 'screenspro.project';
const HISTORY_LIMIT = 100;

/** A project read from a file saved by a newer build, which this one may not fully understand. */
export interface NewerFile {
  /** The project as read. While it is the current project, it can't be edited, saved or autosaved. */
  project: Project;
  version: number;
  writtenBy: string | null;
}

interface State {
  project: Project;
  past: Project[];
  future: Project[];
  newer: NewerFile | null;
}

type Action =
  | { type: 'load'; project: Project; newer?: NewerFile | null }
  | { type: 'rename'; name: string }
  | { type: 'settings'; patch: Partial<ProjectSettings> }
  | { type: 'addScreen'; screen: Screen; afterId?: string }
  | { type: 'replaceScreen'; screen: Screen }
  | { type: 'deleteScreens'; ids: string[] }
  | { type: 'addRaster'; raster: DesignRaster }
  | { type: 'replaceRaster'; raster: DesignRaster }
  | { type: 'deleteRaster'; id: string }
  | { type: 'saveDelivery'; delivery: Delivery }
  | { type: 'deleteDelivery'; id: string }
  | { type: 'saveSheet'; sheet: SpecSheet }
  | { type: 'deleteSheet'; id: string }
  | { type: 'setModel'; model: SetModel | null }
  | { type: 'setLogo'; logo: Logo | null }
  /** The default 3D view, or null for framing that fits the scene. */
  | { type: 'setCamera'; camera: ViewCamera | null }
  /** Background of 3D views as #rrggbb, or null for the default. */
  | { type: 'setViewBackground'; color: string | null }
  /** `for` is the waiting model the data belongs to: data arriving after another project has opened is dropped. */
  | { type: 'hydrateModel'; data: string | null; for?: SetModel }
  | { type: 'undo' }
  | { type: 'redo' };

/** Replace the item with the same id, or append it. */
function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
}

function edit(project: Project, action: Action): Project {
  switch (action.type) {
    case 'load':
      return action.project;
    case 'rename':
      return { ...project, name: action.name };
    case 'settings':
      return { ...project, settings: { ...project.settings, ...action.patch } };
    case 'addScreen': {
      const screens = [...project.screens];
      const at = action.afterId ? screens.findIndex((s) => s.id === action.afterId) + 1 : screens.length;
      screens.splice(at || screens.length, 0, action.screen);
      return { ...project, screens };
    }
    case 'replaceScreen':
      return { ...project, screens: project.screens.map((s) => (s.id === action.screen.id ? action.screen : s)) };
    case 'deleteScreens': {
      const gone = new Set(action.ids);
      return {
        ...project,
        screens: project.screens.filter((s) => !gone.has(s.id)),
        designRasters: project.designRasters.map((r) => ({ ...r, entries: r.entries.filter((e) => !gone.has(e.screenId)) })),
        deliveries: project.deliveries.map((d) => ({
          ...d,
          screenIds: d.screenIds && d.screenIds.filter((id) => !gone.has(id)),
          overrides: Object.fromEntries(Object.entries(d.overrides).filter(([id]) => !gone.has(id))),
          ...(d.manual ? { manual: { ...d.manual, placements: Object.fromEntries(Object.entries(d.manual.placements).filter(([id]) => !gone.has(id))) } } : {}),
        })),
      };
    }
    case 'addRaster':
      return { ...project, designRasters: [...project.designRasters, action.raster] };
    case 'replaceRaster':
      return { ...project, designRasters: project.designRasters.map((r) => (r.id === action.raster.id ? action.raster : r)) };
    case 'deleteRaster': {
      // Deliveries packed from the raster go with it, and spec sheets left with no delivery go too.
      const deliveries = project.deliveries.filter((d) => d.designRasterId !== action.id);
      const kept = new Set(deliveries.map((d) => d.id));
      return {
        ...project,
        designRasters: project.designRasters.filter((r) => r.id !== action.id),
        deliveries,
        specSheets: keepDeliveries(project.specSheets, (id) => kept.has(id)),
      };
    }
    case 'saveDelivery':
      return { ...project, deliveries: upsert(project.deliveries, action.delivery) };
    case 'deleteDelivery':
      return {
        ...project,
        deliveries: project.deliveries.filter((d) => d.id !== action.id),
        specSheets: keepDeliveries(project.specSheets, (id) => id !== action.id),
      };
    case 'saveSheet':
      return { ...project, specSheets: upsert(project.specSheets, action.sheet) };
    case 'deleteSheet':
      return { ...project, specSheets: project.specSheets.filter((s) => s.id !== action.id) };
    case 'setModel':
      return { ...project, model: action.model };
    case 'setLogo':
      return { ...project, logo: action.logo };
    case 'setCamera': {
      const { camera: _old, ...rest } = project;
      return action.camera ? { ...rest, camera: action.camera } : rest;
    }
    case 'setViewBackground': {
      if ((action.color ?? undefined) === project.viewBackground) return project;
      const { viewBackground: _old, ...rest } = project;
      return action.color ? { ...rest, viewBackground: action.color } : rest;
    }
    default:
      return project;
  }
}

/** Whether the current project came from a newer build's file, so it must not be changed or saved. */
export const isNewerFile = (state: Pick<State, 'project' | 'newer'>): boolean => state.newer?.project === state.project;

/** NewerFile details for a loaded file, when it came from a newer build. */
export const newerFile = (loaded: { project: Project; version: number; writtenBy: string | null }): NewerFile | null =>
  loaded.version > FORMAT_VERSION ? loaded : null;

export function reducer(state: State, action: Action): State {
  if (action.type === 'undo') {
    const prev = state.past.at(-1);
    return prev ? { ...state, project: prev, past: state.past.slice(0, -1), future: [state.project, ...state.future] } : state;
  }
  if (action.type === 'redo') {
    const [next, ...rest] = state.future;
    return next ? { ...state, project: next, past: [...state.past, state.project], future: rest } : state;
  }
  if (action.type === 'hydrateModel') {
    // The autosaved model arriving from IndexedDB completes the load; it is not an edit to undo.
    const { model } = state.project;
    if (!model || model.data || (action.for && action.for !== model)) return state;
    const project = { ...state.project, model: action.data ? { ...model, data: action.data } : null };
    return { ...state, project, newer: isNewerFile(state) ? { ...state.newer!, project } : state.newer };
  }
  if (action.type === 'load') {
    // Undo still returns to the project that was open before.
    return { project: action.project, past: [...state.past, state.project].slice(-HISTORY_LIMIT), future: [], newer: action.newer ?? null };
  }
  // A file from a newer build is shown as read: editing it would save a copy missing what this build can't see.
  if (isNewerFile(state)) return state;
  const project = edit(state.project, action);
  if (project === state.project) return state;
  return { ...state, project, past: [...state.past, state.project].slice(-HISTORY_LIMIT), future: [] };
}

function initialState(): State {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const loaded = loadProject(saved);
      return { project: loaded.project, past: [], future: [], newer: newerFile(loaded) };
    }
  } catch {
    // Unreadable or unavailable storage: fall through to the demo project.
  }
  return { project: demoProjectWithModel(), past: [], future: [], newer: null };
}

interface Store extends State {
  /** The current project came from a newer build's file and is read-only. */
  locked: boolean;
  dispatch: (action: Action) => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);

  // The project autosaves to localStorage, which is too small for a set model.
  // The model's data is kept in IndexedDB and rejoined on load. A freshly opened demo
  // fetches its model from the bundled file instead.
  const { model } = state.project;
  const pending = model !== null && model.data === '' ? model : null;
  useEffect(() => {
    if (!pending) return;
    const data = isDemoModelWaiting(pending)
      ? demoModelData()
      : // A demo left before its model arrived has nothing autosaved, so it fetches the file too.
        loadModelData().then((saved) => saved ?? (pending.name === DEMO_MODEL.name ? demoModelData() : null));
    void data.then((d) => dispatch({ type: 'hydrateModel', data: d, for: pending }));
  }, [pending]);

  // Nothing is autosaved while a newer build's file is open, so the copy in storage keeps everything it holds.
  const locked = isNewerFile(state);
  useEffect(() => {
    if (locked) return;
    try {
      const light = model ? { ...state.project, model: { ...model, data: '' } } : state.project;
      localStorage.setItem(STORAGE_KEY, serializeProject(light));
    } catch {
      // Storage full or blocked: the project still lives in memory and can be saved to a file.
    }
  }, [state.project, model, locked]);

  const data = model?.data ?? null;
  useEffect(() => {
    if (!locked && data !== '') saveModelData(data);
  }, [data, locked]);

  const store = useMemo(() => ({ ...state, locked, dispatch }), [state, locked]);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}

// Editing this module re-creates the context, which would detach mounted
// consumers from the provider during hot reload. Reload the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
