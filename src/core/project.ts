import { TILE_PRESETS, sizeFromDiagonal } from './screen';
import { SCHEMA, type Delivery, type DeliveryOverride, type DesignEntry, type DesignRaster, type Group, type FixedScreen, type LedScreen, type Project, type ScaleSpec, type Screen, type ScreenKind, type SpecSheet } from './types';
import { MM_PER_UNIT, UNITS } from './units';

export const newId = (): string => Math.random().toString(36).slice(2, 10);

/** Distinct, mid-lightness hues that stay readable under black or white labels. */
export const PALETTE = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16'];

export function emptyProject(name = 'Untitled project'): Project {
  return {
    schema: SCHEMA,
    name,
    settings: { density: 4, unit: 'in', roundToEven: true, displayUnit: 'm' },
    screens: [],
    groups: [],
    designRasters: [],
    deliveries: [],
    specSheets: [],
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
  p.screens.push(led('Upstage wall', 1, 24, 10, ['stage']));
  p.screens.push(led('Header', 3, 32, 2, ['stage']));
  p.screens.push(led('Portal SL', 3, 2, 12, ['stage', 'portals']));
  p.screens.push(led('Portal SR', 3, 2, 12, ['stage', 'portals']));
  p.screens.push(fixed('IMAG left', 'projection', 1920, 1080, 6096, 3429, ['imag']));
  p.screens.push(fixed('IMAG right', 'projection', 1920, 1080, 6096, 3429, ['imag']));
  p.screens.push(fixed('Confidence', 'monitor', 3840, 2160, 1650.3, 928.3, ['foh']));
  p.groups.push({ id: newId(), name: 'Stage', screenIds: [], rule: { kinds: [], tags: ['stage'] } });
  return p;
}

// ------------------------------------------------------------ serialisation

export function serializeProject(p: Project): string {
  return JSON.stringify(p, null, 2);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function parseScreen(raw: unknown, i: number): Screen {
  const where = `screens[${i}]`;
  if (!isObj(raw)) throw new Error(`${where} is not an object`);
  const base = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name: typeof raw.name === 'string' ? raw.name : `Screen ${i + 1}`,
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : [],
    color: typeof raw.color === 'string' ? raw.color : PALETTE[i % PALETTE.length],
    notes: typeof raw.notes === 'string' ? raw.notes : '',
  };
  const need = (o: Record<string, unknown>, keys: string[], at: string) => {
    for (const k of keys) if (!isNum(o[k])) throw new Error(`${at}.${k} must be a number`);
  };
  if (raw.kind === 'led') {
    if (!isObj(raw.tile)) throw new Error(`${where}.tile is missing`);
    need(raw.tile, ['pxW', 'pxH', 'mmW', 'mmH'], `${where}.tile`);
    need(raw, ['cols', 'rows'], where);
    const t = raw.tile as Record<string, number>;
    return {
      ...base, kind: 'led', cols: raw.cols as number, rows: raw.rows as number,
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

const SCALE_MODES = ['native', 'density', 'manual', 'factor'];

function parseRaster(raw: unknown, i: number, screenIds: Set<string>, fallback: Project['settings']): DesignRaster {
  const where = `designRasters[${i}]`;
  if (!isObj(raw)) throw new Error(`${where} is not an object`);
  const size = isObj(raw.size) && isNum(raw.size.width) && isNum(raw.size.height) ? { width: raw.size.width, height: raw.size.height } : null;
  const entries: DesignEntry[] = [];
  for (const e of Array.isArray(raw.entries) ? raw.entries : []) {
    // Entries for screens that no longer exist are dropped.
    if (!isObj(e) || typeof e.screenId !== 'string' || !screenIds.has(e.screenId)) continue;
    const entry: DesignEntry = { screenId: e.screenId, x: isNum(e.x) ? e.x : 0, y: isNum(e.y) ? e.y : 0 };
    if (isObj(e.scale) && SCALE_MODES.includes(e.scale.mode as string)) entry.scale = e.scale as ScaleSpec;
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
  };
}

const KINDS: ScreenKind[] = ['led', 'projection', 'monitor'];
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function parseGroup(raw: unknown, i: number, screenIds: Set<string>): Group | null {
  if (!isObj(raw)) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name: typeof raw.name === 'string' ? raw.name : `Group ${i + 1}`,
    screenIds: strings(raw.screenIds).filter((id) => screenIds.has(id)),
    rule: isObj(raw.rule) ? { kinds: strings(raw.rule.kinds).filter((k): k is ScreenKind => KINDS.includes(k as ScreenKind)), tags: strings(raw.rule.tags) } : null,
  };
}

/** Deliveries whose design raster is gone are dropped; a missing group falls back to all screens. */
function parseDelivery(raw: unknown, i: number, rasterIds: Set<string>, groupIds: Set<string>, screenIds: Set<string>): Delivery | null {
  if (!isObj(raw) || typeof raw.designRasterId !== 'string' || !rasterIds.has(raw.designRasterId)) return null;
  const overrides: Record<string, DeliveryOverride> = {};
  for (const [id, o] of Object.entries(isObj(raw.overrides) ? raw.overrides : {})) {
    if (!screenIds.has(id) || !isObj(o)) continue;
    const out: DeliveryOverride = {};
    if (o.source === 'scaled' || o.source === 'native') out.source = o.source;
    if (o.lockRotation === true) out.lockRotation = true;
    if (Object.keys(out).length) overrides[id] = out;
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name: typeof raw.name === 'string' ? raw.name : `Delivery ${i + 1}`,
    designRasterId: raw.designRasterId,
    groupId: typeof raw.groupId === 'string' && groupIds.has(raw.groupId) ? raw.groupId : null,
    padding: isNum(raw.padding) && raw.padding >= 0 ? raw.padding : 0,
    align: isNum(raw.align) && raw.align >= 1 ? raw.align : 1,
    allowRotation: raw.allowRotation === true,
    defaultSource: raw.defaultSource === 'native' ? 'native' : 'scaled',
    overrides,
  };
}

/** Sheets whose delivery is gone are dropped. */
function parseSheet(raw: unknown, i: number, deliveryIds: Set<string>): SpecSheet | null {
  if (!isObj(raw) || typeof raw.deliveryId !== 'string' || !deliveryIds.has(raw.deliveryId)) return null;
  const show = isObj(raw.show) ? raw.show : {};
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    title: typeof raw.title === 'string' ? raw.title : `Spec sheet ${i + 1}`,
    deliveryId: raw.deliveryId,
    fields: (Array.isArray(raw.fields) ? raw.fields : [])
      .filter(isObj)
      .map((f) => ({ label: typeof f.label === 'string' ? f.label : '', value: typeof f.value === 'string' ? f.value : '' })),
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    show: {
      deliveryDiagram: show.deliveryDiagram !== false,
      designDiagram: show.designDiagram !== false,
      screenList: show.screenList !== false,
      pixelMap: show.pixelMap !== false,
    },
  };
}

/** Parse and validate a project file. Throws an Error with a readable message. */
export function parseProject(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('File is not valid JSON');
  }
  if (!isObj(raw)) throw new Error('File is not a ScreensPro project');
  if (raw.schema !== SCHEMA) throw new Error(`Unsupported project schema "${String(raw.schema)}" (expected ${SCHEMA})`);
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

  const groups = (Array.isArray(raw.groups) ? raw.groups : []).map((g, i) => parseGroup(g, i, screenIds)).filter((g) => g !== null);
  const designRasters = Array.isArray(raw.designRasters) ? raw.designRasters.map((r, i) => parseRaster(r, i, screenIds, settings)) : [];
  const rasterIds = new Set(designRasters.map((r) => r.id));
  const groupIds = new Set(groups.map((g) => g.id));
  const deliveries = (Array.isArray(raw.deliveries) ? raw.deliveries : []).map((d, i) => parseDelivery(d, i, rasterIds, groupIds, screenIds)).filter((d) => d !== null);

  const deliveryIds = new Set(deliveries.map((d) => d.id));
  const specSheets = (Array.isArray(raw.specSheets) ? raw.specSheets : []).map((x, i) => parseSheet(x, i, deliveryIds)).filter((x) => x !== null);

  return { schema: SCHEMA, name: typeof raw.name === 'string' ? raw.name : base.name, settings, screens, groups, designRasters, deliveries, specSheets };
}
