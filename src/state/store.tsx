import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { demoProject, parseProject, serializeProject } from '../core/project';
import type { DesignRaster, Project, ProjectSettings, Screen } from '../core/types';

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
  | { type: 'undo' }
  | { type: 'redo' };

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
    case 'deleteRaster':
      return {
        ...project,
        designRasters: project.designRasters.filter((r) => r.id !== action.id),
        deliveries: project.deliveries.filter((d) => d.designRasterId !== action.id),
      };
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
