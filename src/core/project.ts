import { TILE_PRESETS, sizeFromDiagonal } from './screen';
import { FORMAT_VERSION, SCHEMA, type Delivery, type DeliveryOverride, type DesignEntry, type ManualPlacement, type DesignRaster, type FixedScreen, type LedScreen, type Logo, type Placement, type Project, type ScaleSpec, type Screen, type ScreenKind, type SetModel, type SnapshotItem, type SpecBlock, type SpecField, type SpecRevision, type SpecSheet, type SurfaceAssignment, type ViewCamera } from './types';
import { MM_PER_UNIT, UNITS, type Unit } from './units';

export const newId = (): string => Math.random().toString(36).slice(2, 10);

/** Distinct, mid-lightness hues that stay readable under black or white labels. */
export const PALETTE = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16'];

export function emptyProject(name = 'Untitled project'): Project {
  return {
    schema: SCHEMA,
    name,
    settings: { density: 4, unit: 'in', roundToEven: true, displayUnit: 'm' },
    screens: [],
    designRasters: [],
    deliveries: [],
    specSheets: [],
    model: null,
    logo: null,
  };
}

export function newScreen(kind: ScreenKind, existing: Screen[]): Screen {
  const base = {
    id: newId(),
    name: uniqueName(kind === 'led' ? 'LED wall' : kind === 'projection' ? 'Projection' : 'Monitor', existing),
    tags: [],
    color: PALETTE[existing.length % PALETTE.length],
    notes: '',
  };
  if (kind === 'led') return { ...base, kind, tile: { ...TILE_PRESETS[1] }, cols: 8, rows: 4 };
  if (kind === 'projection') return { ...base, kind, pxW: 1920, pxH: 1080, mmW: 4877, mmH: 2743 };
  const res = { width: 1920, height: 1080 };
  const size = sizeFromDiagonal(55 * MM_PER_UNIT.in, res);
  return { ...base, kind, pxW: res.width, pxH: res.height, mmW: round1(size.width), mmH: round1(size.height) };
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** "Name", "Name 2", "Name 3"... avoiding names already in use. */
export function uniqueName(name: string, existing: Screen[]): string {
  const taken = new Set(existing.map((s) => s.name));
  if (!taken.has(name)) return name;
  const stem = name.replace(/ \d+$/, '');
  for (let n = 2; ; n++) if (!taken.has(`${stem} ${n}`)) return `${stem} ${n}`;
}

export function duplicateScreen(s: Screen, existing: Screen[]): Screen {
  return { ...structuredClone(s), id: newId(), name: uniqueName(s.name, existing) };
}

/** A small show to explore the app with. */
export function demoProject(): Project {
  const p = emptyProject('Demo show');
  const led = (name: string, preset: number, cols: number, rows: number, tags: string[]): LedScreen => ({
    id: newId(), name, tags, color: PALETTE[p.screens.length % PALETTE.length], notes: '',
    kind: 'led', tile: { ...TILE_PRESETS[preset] }, cols, rows,
  });
  const fixed = (name: string, kind: FixedScreen['kind'], pxW: number, pxH: number, mmW: number, mmH: number, tags: string[]): FixedScreen => ({
    id: newId(), name, tags, color: PALETTE[p.screens.length % PALETTE.length], notes: '', kind, pxW, pxH, mmW, mmH,
  });
  // The upstage wall has stepped top corners: 3, 2 and 1 tiles left out of the top three rows at each end.
  const corners = [3, 2, 1].flatMap((n, row) => Array.from({ length: n }, (_, i) => [{ col: i, row }, { col: 23 - i, row }]).flat());
  p.screens.push({ ...led('Upstage wall', 1, 24, 10, ['stage']), removed: corners });
  p.screens.push(led('Header', 3, 32, 2, ['stage']));
  p.screens.push(led('Portal SL', 3, 2, 12, ['stage', 'portals']));
  p.screens.push(led('Portal SR', 3, 2, 12, ['stage', 'portals']));
  p.screens.push(fixed('IMAG left', 'projection', 3840, 2160, 6096, 3429, ['imag']));
  p.screens.push(fixed('IMAG right', 'projection', 3840, 2160, 6096, 3429, ['imag']));
  // A simple stage: wall upstage, header above, portals and IMAG angled in.
  const at = (x: number, y: number, z: number, rotY = 0): Placement => ({ x, y, z, rotX: 0, rotY, rotZ: 0 });
  [at(0, 1000, 0), at(0, 6200, 1500), at(7000, 0, 2000, -20), at(-7000, 0, 2000, 20), at(-13000, 3000, 1000, 15), at(13000, 3000, 1000, -15)].forEach((placement, i) => {
    p.screens[i].placement = placement;
  });
  return p;
}

// ------------------------------------------------------------ serialization

/** The app version saved into each file, to help work out later what wrote it. */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

export function serializeProject(p: Project): string {
  const { schema, ...rest } = p;
  return JSON.stringify({ schema, writtenBy: APP_VERSION, ...rest }, null, 2);
}

/** Upgrades a raw project file from one format version to the next. */
export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/**
 * MIGRATIONS[n - 1] upgrades a version n file to version n + 1, so FORMAT_VERSION is always
 * MIGRATIONS.length + 1. Each runs on the raw JSON before it is parsed. Once released, a
 * migration is never changed: files in the wild depend on it. Version 1 files from before
 * versioning (shared groups, older spec sheet layouts) are still recognised by their shape
 * in the parsers below.
 */
export const MIGRATIONS: Migration[] = [];

/** Bring a raw file up to the newest version by running each migration after its version in turn. */
export function migrate(raw: Record<string, unknown>, from: number, migrations: Migration[] = MIGRATIONS): Record<string, unknown> {
  let out = raw;
  for (let v = from; v <= migrations.length; v++) out = migrations[v - 1](out);
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const parsePlacement = (raw: Record<string, unknown>): Placement => {
  const n = (v: unknown) => (isNum(v) ? v : 0);
  return { x: n(raw.x), y: n(raw.y), z: n(raw.z), rotX: n(raw.rotX), rotY: n(raw.rotY), rotZ: n(raw.rotZ) };
};

/** A scale spec with every field it needs, or undefined. Unusable specs fall back to the default. */
function parseScale(raw: unknown): ScaleSpec | undefined {
  if (!isObj(raw)) return undefined;
  if (raw.mode === 'native') return { mode: 'native' };
  const pos = (v: unknown): v is number => isNum(v) && v > 0;
  const opts = {
    ...(typeof raw.roundToEven === 'boolean' ? { roundToEven: raw.roundToEven } : {}),
    ...(typeof raw.preserveAspect === 'boolean' ? { preserveAspect: raw.preserveAspect } : {}),
  };
  if (raw.mode === 'density')
    return { mode: 'density', ...(pos(raw.density) ? { density: raw.density } : {}), ...(UNITS.includes(raw.unit as never) ? { unit: raw.unit as Unit } : {}), ...opts };
  if (raw.mode === 'manual' && pos(raw.width) && pos(raw.height)) return { mode: 'manual', width: raw.width, height: raw.height, ...opts };
  if (raw.mode === 'factor' && pos(raw.factor)) return { mode: 'factor', factor: raw.factor, ...opts };
  return undefined;
}

function parseScreen(raw: unknown, i: number): Screen {
  const where = `screens[${i}]`;
  if (!isObj(raw)) throw new Error(`${where} is not an object`);
  const base = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name: typeof raw.name === 'string' ? raw.name : `Screen ${i + 1}`,
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : [],
    color: typeof raw.color === 'string' ? raw.color : PALETTE[i % PALETTE.length],
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    ...(isObj(raw.placement) ? { placement: parsePlacement(raw.placement) } : {}),
    ...(parseScale(raw.scale) ? { scale: parseScale(raw.scale) } : {}),
  };
  const need = (o: Record<string, unknown>, keys: string[], at: string) => {
    for (const k of keys) if (!isNum(o[k])) throw new Error(`${at}.${k} must be a number`);
  };
  if (raw.kind === 'led') {
    if (!isObj(raw.tile)) throw new Error(`${where}.tile is missing`);
    need(raw.tile, ['pxW', 'pxH', 'mmW', 'mmH'], `${where}.tile`);
    need(raw, ['cols', 'rows'], where);
    const t = raw.tile as Record<string, number>;
    const removed = (Array.isArray(raw.removed) ? raw.removed : []).flatMap((r) => (isObj(r) && isNum(r.col) && isNum(r.row) ? [{ col: r.col, row: r.row }] : []));
    return {
      ...base, kind: 'led', cols: raw.cols as number, rows: raw.rows as number, ...(removed.length ? { removed } : {}),
      tile: { name: typeof raw.tile.name === 'string' ? raw.tile.name : 'Custom', pxW: t.pxW, pxH: t.pxH, mmW: t.mmW, mmH: t.mmH },
    };
  }
  if (raw.kind === 'projection' || raw.kind === 'monitor') {
    need(raw, ['pxW', 'pxH', 'mmW', 'mmH'], where);
    const r = raw as Record<string, number>;
    return { ...base, kind: raw.kind, pxW: r.pxW, pxH: r.pxH, mmW: r.mmW, mmH: r.mmH };
  }
  throw new Error(`${where}.kind "${String(raw.kind)}" is not a known screen type`);
}

function parseRaster(raw: unknown, i: number, screenIds: Set<string>, fallback: Project['settings']): DesignRaster {
  const where = `designRasters[${i}]`;
  if (!isObj(raw)) throw new Error(`${where} is not an object`);
  const size = isObj(raw.size) && isNum(raw.size.width) && isNum(raw.size.height) ? { width: raw.size.width, height: raw.size.height } : null;
  const entries: DesignEntry[] = [];
  for (const e of Array.isArray(raw.entries) ? raw.entries : []) {
    // Entries for screens that no longer exist are dropped.
    if (!isObj(e) || typeof e.screenId !== 'string' || !screenIds.has(e.screenId)) continue;
    const entry: DesignEntry = { screenId: e.screenId, x: isNum(e.x) ? e.x : 0, y: isNum(e.y) ? e.y : 0 };
    const scale = parseScale(e.scale);
    if (scale) entry.scale = scale;
    entries.push(entry);
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name: typeof raw.name === 'string' ? raw.name : `Design ${i + 1}`,
    density: isNum(raw.density) && raw.density > 0 ? raw.density : fallback.density,
    unit: UNITS.includes(raw.unit as never) ? (raw.unit as DesignRaster['unit']) : fallback.unit,
    roundToEven: typeof raw.roundToEven === 'boolean' ? raw.roundToEven : fallback.roundToEven,
    size,
    entries,
    ...(isObj(raw.front) && isNum(raw.front.x) && isNum(raw.front.y) ? { front: { x: raw.front.x, y: raw.front.y } } : {}),
  };
}

const KINDS: ScreenKind[] = ['led', 'projection', 'monitor'];
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * Groups were shared, named screen sets (hand-picked, or matched by type and tag) that
 * deliveries pointed at. They are gone; this resolves each old group to its screen ids
 * so deliveries can take them over. Returns group id -> screen ids.
 */
function parseLegacyGroups(raw: unknown, screens: Screen[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const g of Array.isArray(raw) ? raw : []) {
    if (!isObj(g) || typeof g.id !== 'string') continue;
    let members: Screen[];
    if (isObj(g.rule)) {
      const kinds = strings(g.rule.kinds).filter((k) => KINDS.includes(k as ScreenKind));
      const tags = strings(g.rule.tags);
      members = screens.filter((s) => (!kinds.length || kinds.includes(s.kind)) && (!tags.length || tags.some((t) => s.tags.includes(t))));
    } else {
      const ids = new Set(strings(g.screenIds));
      members = screens.filter((s) => ids.has(s.id));
    }
    out.set(g.id, members.map((s) => s.id));
  }
  return out;
}

/**
 * Deliveries whose design raster is gone are dropped. A delivery saved when screens were
 * chosen through a shared group gets that group's screens as its own list.
 */
function parseDelivery(raw: unknown, i: number, rasterIds: Set<string>, legacyGroups: Map<string, string[]>, screenIds: Set<string>): Delivery | null {
  if (!isObj(raw) || typeof raw.designRasterId !== 'string' || !rasterIds.has(raw.designRasterId)) return null;
  const overrides: Record<string, DeliveryOverride> = {};
  for (const [id, o] of Object.entries(isObj(raw.overrides) ? raw.overrides : {})) {
    if (!screenIds.has(id) || !isObj(o)) continue;
    const out: DeliveryOverride = {};
    if (o.source === 'scaled' || o.source === 'native') out.source = o.source;
    if (o.lockRotation === true) out.lockRotation = true;
    if (Object.keys(out).length) overrides[id] = out;
  }
  const manual = isObj(raw.manual) ? raw.manual : null;
  const placements: Record<string, ManualPlacement> = {};
  for (const [id, pl] of Object.entries(manual && isObj(manual.placements) ? manual.placements : {})) {
    if (!screenIds.has(id) || !isObj(pl) || !isNum(pl.x) || !isNum(pl.y)) continue;
    placements[id] = { x: Math.max(0, Math.round(pl.x)), y: Math.max(0, Math.round(pl.y)), ...(pl.rotated === true ? { rotated: true as const } : {}) };
  }
  const size = manual && isObj(manual.size) && isNum(manual.size.width) && isNum(manual.size.height) && manual.size.width >= 1 && manual.size.height >= 1
    ? { width: Math.round(manual.size.width), height: Math.round(manual.size.height) }
    : null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name: typeof raw.name === 'string' ? raw.name : `Delivery ${i + 1}`,
    designRasterId: raw.designRasterId,
    screenIds: Array.isArray(raw.screenIds) ? strings(raw.screenIds).filter((id) => screenIds.has(id)) : typeof raw.groupId === 'string' ? (legacyGroups.get(raw.groupId) ?? null) : null,
    padding: isNum(raw.padding) && raw.padding >= 0 ? raw.padding : 0,
    align: isNum(raw.align) && raw.align >= 1 ? raw.align : 1,
    allowRotation: raw.allowRotation === true,
    defaultSource: raw.defaultSource === 'native' ? 'native' : 'scaled',
    overrides,
    ...(raw.arrangement === 'manual' ? { arrangement: 'manual' as const } : {}),
    ...(manual ? { manual: { size, placements } } : {}),
  };
}

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

const parseFields = (raw: unknown): SpecField[] => (Array.isArray(raw) ? raw : []).filter(isObj).map((f) => ({ label: str(f.label), value: str(f.value) }));

function parseBlock(raw: unknown): SpecBlock | null {
  if (!isObj(raw)) return null;
  const id = typeof raw.id === 'string' && raw.id ? raw.id : newId();
  if (raw.kind === 'screens') return { id, kind: 'screens', title: str(raw.title, 'Screens'), ...(raw.layout === 'gallery' || raw.layout === 'both' ? { layout: raw.layout } : {}) };
  if (raw.kind === 'viewer') return { id, kind: 'viewer', title: str(raw.title, '3D View') };
  if (raw.kind === 'designs') return { id, kind: 'designs', title: str(raw.title, 'Design Rasters') };
  if (raw.kind === 'templates') return { id, kind: 'templates', title: str(raw.title, 'Templates') };
  if (raw.kind === 'revisions') return { id, kind: 'revisions', title: str(raw.title, 'Revisions') };
  if (raw.kind === 'text') return { id, kind: 'text', title: str(raw.title), fields: parseFields(raw.fields), body: str(raw.body) };
  return null;
}

function parseSnapshotItem(raw: unknown): SnapshotItem | null {
  if (!isObj(raw) || typeof raw.key !== 'string') return null;
  const fields = (Array.isArray(raw.fields) ? raw.fields : []).filter(isObj).map((f) => ({ label: str(f.label), value: str(f.value), ...(typeof f.same === 'string' ? { same: f.same } : {}) }));
  return { key: raw.key, where: str(raw.where), ...(typeof raw.group === 'string' ? { group: raw.group } : {}), fields };
}

function parseRevision(raw: unknown, i: number): SpecRevision | null {
  if (!isObj(raw)) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    label: str(raw.label, `Rev ${i + 1}`),
    date: str(raw.date),
    changes: strings(raw.changes),
    snapshot: (Array.isArray(raw.snapshot) ? raw.snapshot : []).map(parseSnapshotItem).filter((x) => x !== null),
  };
}

/**
 * Deliveries that are gone are removed from a sheet; a sheet left with none is dropped.
 * Sheets saved in earlier layouts are converted.
 */
function parseSheet(raw: unknown, i: number, deliveryIds: Set<string>): SpecSheet | null {
  if (!isObj(raw)) return null;
  const listed = Array.isArray(raw.deliveryIds) ? raw.deliveryIds : [raw.deliveryId];
  const ids = [...new Set(listed.filter((d): d is string => typeof d === 'string' && deliveryIds.has(d)))];
  if (!ids.length) return null;
  const show = isObj(raw.show) ? raw.show : {};
  const blocks: SpecBlock[] = Array.isArray(raw.blocks)
    ? raw.blocks.map(parseBlock).filter((b) => b !== null)
    : [
        { id: newId(), kind: 'text', title: 'Details', fields: parseFields(raw.fields), body: str(raw.notes) },
        ...(show.screenList !== false ? [{ id: newId(), kind: 'screens' as const, title: 'Screens' }] : []),
        { id: newId(), kind: 'templates', title: 'Templates' },
      ];
  // Design rasters used to be drawn inside each delivery. Sheets from then get the section that replaced it.
  const at = blocks.findIndex((b) => b.kind === 'templates');
  if ('designDiagram' in show && show.designDiagram !== false && at >= 0 && !blocks.some((b) => b.kind === 'designs')) {
    blocks.splice(at, 0, { id: newId(), kind: 'designs', title: 'Design Rasters' });
  }
  // That section was called Templates by default; keep the name only if the author chose another.
  if ('designDiagram' in show || !Array.isArray(raw.blocks)) {
    for (const b of blocks) if (b.kind === 'templates' && b.title === 'Templates') b.title = 'Delivery Rasters';
  }
  // Sheets from before revisions get the section, which stays out of print until a revision is issued.
  if (!Array.isArray(raw.revisions) && !blocks.some((b) => b.kind === 'revisions')) blocks.push({ id: newId(), kind: 'revisions', title: 'Revisions' });
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    title: str(raw.title, `Spec sheet ${i + 1}`),
    deliveryIds: ids,
    blocks,
    show: {
      deliveryDiagram: show.deliveryDiagram !== false,
      pixelMap: show.pixelMap !== false,
    },
    revisions: (Array.isArray(raw.revisions) ? raw.revisions : []).map(parseRevision).filter((x) => x !== null),
  };
}

function parseModel(raw: unknown): SetModel | null {
  if (!isObj(raw) || typeof raw.data !== 'string') return null;
  const count = (v: unknown) => (isNum(v) && v >= 0 ? v : 0);
  const surfaces = (Array.isArray(raw.surfaces) ? raw.surfaces : []).flatMap((s): SurfaceAssignment[] =>
    isObj(s) && typeof s.object === 'string' && typeof s.material === 'string' && (s.screenId === null || typeof s.screenId === 'string') ? [{ object: s.object, material: s.material, screenId: s.screenId }] : [],
  );
  return {
    name: str(raw.name, 'model.glb'),
    data: raw.data,
    meshes: count(raw.meshes),
    triangles: count(raw.triangles),
    textures: count(raw.textures),
    ...(raw.matchNames === false ? { matchNames: false } : {}),
    ...(surfaces.length ? { surfaces } : {}),
  };
}

function parseLogo(raw: unknown): Logo | null {
  if (!isObj(raw) || typeof raw.data !== 'string' || !raw.data.startsWith('data:image/')) return null;
  if (!isNum(raw.width) || !isNum(raw.height) || raw.width <= 0 || raw.height <= 0) return null;
  return { name: str(raw.name, 'logo.png'), data: raw.data, width: raw.width, height: raw.height, ...(raw.onDark === true ? { onDark: true } : {}) };
}

export interface LoadedProject {
  project: Project;
  /** The format version the file was saved in. Above FORMAT_VERSION, it came from a newer build. */
  version: number;
  /** The app version that wrote the file, when it says. */
  writtenBy: string | null;
}

/**
 * Read a project file of any version. Older files are migrated. Newer files are read as far as
 * this build understands them: whatever they hold that it doesn't know is left out, so callers
 * should not save over them.
 */
export function loadProject(text: string): LoadedProject {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('File is not valid JSON');
  }
  const match = isObj(raw) && typeof raw.schema === 'string' ? /^screenspro\/(\d+)$/.exec(raw.schema) : null;
  if (!isObj(raw) || !match || Number(match[1]) < 1) throw new Error('File is not a ScreensPro project');
  const version = Number(match[1]);
  const writtenBy = typeof raw.writtenBy === 'string' ? raw.writtenBy : null;
  if (version <= FORMAT_VERSION) return { project: parseCurrent(migrate(raw, version)), version, writtenBy };
  try {
    return { project: parseCurrent(raw), version, writtenBy };
  } catch {
    throw new Error(`It was saved by a newer version of ScreensPro${writtenBy ? ` (${writtenBy})` : ''} that this one can't read. Reload the page to update.`);
  }
}

/** Parse and validate a project file. Throws an Error with a readable message. */
export function parseProject(text: string): Project {
  return loadProject(text).project;
}

function parseCurrent(raw: Record<string, unknown>): Project {
  if (!Array.isArray(raw.screens)) throw new Error('Project has no screens list');

  const base = emptyProject();
  const s = isObj(raw.settings) ? raw.settings : {};
  const unit = (v: unknown, fallback: Project['settings']['unit']) =>
    UNITS.includes(v as never) ? (v as Project['settings']['unit']) : fallback;

  const settings: Project['settings'] = {
    density: isNum(s.density) && s.density > 0 ? s.density : base.settings.density,
    unit: unit(s.unit, base.settings.unit),
    roundToEven: typeof s.roundToEven === 'boolean' ? s.roundToEven : base.settings.roundToEven,
    displayUnit: unit(s.displayUnit, base.settings.displayUnit),
  };
  const screens = raw.screens.map(parseScreen);
  const screenIds = new Set(screens.map((x) => x.id));

  const legacyGroups = parseLegacyGroups(raw.groups, screens);
  const designRasters = Array.isArray(raw.designRasters) ? raw.designRasters.map((r, i) => parseRaster(r, i, screenIds, settings)) : [];
  const rasterIds = new Set(designRasters.map((r) => r.id));
  const deliveries = (Array.isArray(raw.deliveries) ? raw.deliveries : []).map((d, i) => parseDelivery(d, i, rasterIds, legacyGroups, screenIds)).filter((d) => d !== null);

  const deliveryIds = new Set(deliveries.map((d) => d.id));
  const specSheets = (Array.isArray(raw.specSheets) ? raw.specSheets : []).map((x, i) => parseSheet(x, i, deliveryIds)).filter((x) => x !== null);

  return { schema: SCHEMA, name: typeof raw.name === 'string' ? raw.name : base.name, settings, screens, designRasters, deliveries, specSheets, model: parseModel(raw.model), logo: parseLogo(raw.logo), ...withCamera(parseCamera(raw.camera)) };
}

const withCamera = (camera: ViewCamera | null) => (camera ? { camera } : {});

export function parseCamera(raw: unknown): ViewCamera | null {
  if (!isObj(raw) || !Array.isArray(raw.target) || raw.target.length !== 3 || !raw.target.every(isNum)) return null;
  if (!isNum(raw.yaw) || !isNum(raw.pitch) || !isNum(raw.dist) || raw.dist <= 0) return null;
  const [x, y, z] = raw.target as number[];
  return { yaw: raw.yaw, pitch: Math.min(1.55, Math.max(-0.2, raw.pitch)), dist: raw.dist, target: [x, y, z] };
}
