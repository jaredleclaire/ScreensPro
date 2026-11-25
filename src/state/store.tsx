import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { demoProject, parseProject, serializeProject } from '../core/project';
import type { Delivery, DesignRaster, Group, Project, ProjectSettings, Screen, SpecSheet } from '../core/types';

const STORAGE_KEY = 'screenspro.project';
const HISTORY_LIMIT = 100;

interface State {
  project: Project;
  past: Project[];
  future: Project[];
}

type Action =
  | { type: 'load'; project: Project }
  | { type: 'rename'; name: string }
  | { type: 'settings'; patch: Partial<ProjectSettings> }
  | { type: 'addScreen'; screen: Screen; afterId?: string }
  | { type: 'replaceScreen'; screen: Screen }
  | { type: 'deleteScreens'; ids: string[] }
  | { type: 'addRaster'; raster: DesignRaster }
  | { type: 'replaceRaster'; raster: DesignRaster }
  | { type: 'deleteRaster'; id: string }
  | { type: 'saveGroup'; group: Group }
  | { type: 'deleteGroup'; id: string }
  | { type: 'saveDelivery'; delivery: Delivery }
  | { type: 'deleteDelivery'; id: string }
  | { type: 'saveSheet'; sheet: SpecSheet }
  | { type: 'deleteSheet'; id: string }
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
        groups: project.groups.map((g) => ({ ...g, screenIds: g.screenIds.filter((id) => !gone.has(id)) })),
        designRasters: project.designRasters.map((r) => ({ ...r, entries: r.entries.filter((e) => !gone.has(e.screenId)) })),
        deliveries: project.deliveries.map((d) => ({
          ...d,
          overrides: Object.fromEntries(Object.entries(d.overrides).filter(([id]) => !gone.has(id))),
        })),
      };
    }
    case 'addRaster':
      return { ...project, designRasters: [...project.designRasters, action.raster] };
    case 'replaceRaster':
      return { ...project, designRasters: project.designRasters.map((r) => (r.id === action.raster.id ? action.raster : r)) };
    case 'deleteRaster': {
      // Deliveries packed from the raster go with it, and their spec sheets with them.
      const deliveries = project.deliveries.filter((d) => d.designRasterId !== action.id);
      const kept = new Set(deliveries.map((d) => d.id));
      return {
        ...project,
        designRasters: project.designRasters.filter((r) => r.id !== action.id),
        deliveries,
        specSheets: project.specSheets.filter((s) => kept.has(s.deliveryId)),
      };
    }
    case 'saveGroup':
      return { ...project, groups: upsert(project.groups, action.group) };
    case 'deleteGroup':
      return {
        ...project,
        groups: project.groups.filter((g) => g.id !== action.id),
        deliveries: project.deliveries.map((d) => (d.groupId === action.id ? { ...d, groupId: null } : d)),
      };
    case 'saveDelivery':
      return { ...project, deliveries: upsert(project.deliveries, action.delivery) };
    case 'deleteDelivery':
      return {
        ...project,
        deliveries: project.deliveries.filter((d) => d.id !== action.id),
        specSheets: project.specSheets.filter((s) => s.deliveryId !== action.id),
      };
    case 'saveSheet':
      return { ...project, specSheets: upsert(project.specSheets, action.sheet) };
    case 'deleteSheet':
      return { ...project, specSheets: project.specSheets.filter((s) => s.id !== action.id) };
    default:
      return project;
  }
}

function reducer(state: State, action: Action): State {
  if (action.type === 'undo') {
    const prev = state.past.at(-1);
    return prev ? { project: prev, past: state.past.slice(0, -1), future: [state.project, ...state.future] } : state;
  }
  if (action.type === 'redo') {
    const [next, ...rest] = state.future;
    return next ? { project: next, past: [...state.past, state.project], future: rest } : state;
  }
  const project = edit(state.project, action);
  if (project === state.project) return state;
  return { project, past: [...state.past, state.project].slice(-HISTORY_LIMIT), future: [] };
}

function initialState(): State {
  let project: Project | null = null;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) project = parseProject(saved);
  } catch {
    // Unreadable or unavailable storage: fall through to the demo project.
  }
  return { project: project ?? demoProject(), past: [], future: [] };
}

interface Store extends State {
  dispatch: (action: Action) => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serializeProject(state.project));
    } catch {
      // Storage full or blocked: the project still lives in memory and can be saved to a file.
    }
  }, [state.project]);

  const store = useMemo(() => ({ ...state, dispatch }), [state]);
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
