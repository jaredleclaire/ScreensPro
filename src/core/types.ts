import type { Unit } from './units';

export interface Size {
  width: number;
  height: number;
}

// ---------------------------------------------------------------- screens

export type ScreenKind = 'led' | 'projection' | 'monitor';

export interface LedTile {
  name: string;
  pxW: number;
  pxH: number;
  mmW: number;
  mmH: number;
}

/**
 * Where a screen sits in the venue. Positions are millimeters from a shared origin
 * and locate the center of the screen's bottom edge; rotations are degrees.
 * +X is to the audience's right, +Y is up, +Z is toward the audience. With no
 * rotation a screen faces the audience.
 */
export interface Placement {
  x: number;
  y: number;
  z: number;
  /** Tilt, about the screen's bottom edge. */
  rotX: number;
  /** Pan: positive turns the face toward +X. */
  rotY: number;
  /** Roll. */
  rotZ: number;
}

interface ScreenBase {
  id: string;
  name: string;
  tags: string[];
  /** Identifying color, shared by every raster and pattern the screen appears in. */
  color: string;
  notes: string;
  /** Omitted until the screen has been placed; unplaced screens are left out of 3D views. */
  placement?: Placement;
  /** How this screen's design resolution is derived. Omitted = density mode at the default density. */
  scale?: ScaleSpec;
}

/** One tile of an LED wall, counted from zero at the top-left as the audience sees it. */
export interface TilePos {
  col: number;
  row: number;
}

/** LED wall: resolution and physical size are derived from tile spec x tile count. */
export interface LedScreen extends ScreenBase {
  kind: 'led';
  tile: LedTile;
  cols: number;
  rows: number;
  /**
   * Tiles left out of the wall, for doorways, steps and shaped walls. Resolution and
   * physical size still describe the full cols x rows rectangle. Omitted = none.
   */
  removed?: TilePos[];
}

/** Projection surface or flat panel: resolution and physical size are entered directly. */
export interface FixedScreen extends ScreenBase {
  kind: 'projection' | 'monitor';
  pxW: number;
  pxH: number;
  mmW: number;
  mmH: number;
}

export type Screen = LedScreen | FixedScreen;

// ---------------------------------------------------------------- scaling

/**
 * How a screen's design resolution is derived. Stored as intent and resolved
 * on demand, so changing a screen or a target density flows through.
 *
 * Each screen carries its own spec. A design raster entry may replace it for
 * that raster only.
 *
 * native  - the screen's hardware resolution, untouched.
 * density - physical size x pixels-per-unit. Omitted density/unit inherit
 *           from the surrounding context (design raster or project).
 * manual  - explicit pixel dimensions.
 * factor  - native resolution x a multiplier.
 */
export type ScaleSpec =
  | { mode: 'native' }
  | { mode: 'density'; density?: number; unit?: Unit; roundToEven?: boolean; preserveAspect?: boolean }
  | { mode: 'manual'; width: number; height: number; roundToEven?: boolean; preserveAspect?: boolean }
  | { mode: 'factor'; factor: number; roundToEven?: boolean; preserveAspect?: boolean };

export type ScaleMode = ScaleSpec['mode'];

/** Defaults a ScaleSpec inherits from. */
export interface ScaleContext {
  density: number;
  unit: Unit;
  roundToEven: boolean;
}

// ---------------------------------------------------------------- rasters

export interface DesignEntry {
  screenId: string;
  x: number;
  y: number;
  /** Replaces the screen's own scaling in this raster. Omitted = the screen's scaling. */
  scale?: ScaleSpec;
}

/** Screens at a normalized pixel density, laid out for content production. */
export interface DesignRaster extends ScaleContext {
  id: string;
  name: string;
  /** Fixed pixel size, or null to fit the content. */
  size: Size | null;
  entries: DesignEntry[];
  /**
   * The raster pixel the stage origin falls on in the set's front view, recorded when the
   * screens are laid out from the set, so the front view can be drawn behind them at the
   * raster's density. Omitted = not recorded; it is then worked out from the layout.
   */
  front?: { x: number; y: number };
}

export interface DeliveryOverride {
  /** Pack this screen at its design (scaled) size or its native resolution. */
  source?: 'scaled' | 'native';
  /** Prevent the packer from rotating this screen. */
  lockRotation?: boolean;
}

/** Where a screen sits in a hand-placed delivery. */
export interface ManualPlacement {
  /** Top-left corner in delivery pixels, after any rotation. */
  x: number;
  y: number;
  /** Turned 90 degrees clockwise. */
  rotated?: true;
}

/** A delivery laid out by hand instead of packed. */
export interface ManualLayout {
  /** Fixed raster size, or null for the extent of the screens measured from the origin. */
  size: Size | null;
  /** Keyed by screen id. Screens without one are packed below the placed screens until moved. */
  placements: Record<string, ManualPlacement>;
}

/** A design raster, restricted to chosen screens and packed as tightly as possible, or placed by hand. */
export interface Delivery {
  id: string;
  name: string;
  designRasterId: string;
  /**
   * Screens included. null = every screen in the design raster, including any added later;
   * a list is exactly those screens, so a screen added later stays out until it is ticked.
   */
  screenIds: string[] | null;
  padding: number;
  /** Region coordinates snap to multiples of this many pixels. */
  align: number;
  allowRotation: boolean;
  defaultSource: 'scaled' | 'native';
  overrides: Record<string, DeliveryOverride>;
  /** 'manual' places screens from `manual`; absent packs them. */
  arrangement?: 'manual';
  /** The hand-placed layout. Kept while packing, so switching back restores it. */
  manual?: ManualLayout;
}

// ---------------------------------------------------------------- spec sheets

export interface SpecField {
  label: string;
  value: string;
}

/** How a sheet lists its screens: a table of figures, cards with each screen's test pattern, or the cards then the table. */
export type ScreenListLayout = 'table' | 'gallery' | 'both';

/**
 * One section of a spec sheet, printed in list order.
 *
 * text      - written by the author: labeled rows and a paragraph of prose.
 * screens   - generated: every screen the sheet's templates use.
 * viewer    - generated: a 3D view of those screens, for the ones that have a position.
 * designs   - generated: each design raster the sheet's deliveries are packed from, once, in full.
 * templates - generated: each delivery's raster, diagram and pixel map.
 * revisions - generated: the sheet's issued revisions and what changed in each.
 */
export type SpecBlock =
  | { id: string; kind: 'text'; title: string; fields: SpecField[]; body: string }
  | { id: string; kind: 'screens'; title: string; layout?: ScreenListLayout }
  | { id: string; kind: 'viewer'; title: string }
  | { id: string; kind: 'designs'; title: string }
  | { id: string; kind: 'templates'; title: string }
  | { id: string; kind: 'revisions'; title: string };

/** One thing a sheet states, as recorded when a revision is issued. */
export interface SnapshotItem {
  /** Stable identity, so the item is matched across revisions even when renamed. */
  key: string;
  /** How a change to it is introduced, e.g. "Screen Upstage wall". */
  where: string;
  /** The raster a placed screen belongs to. Several screens that only moved in one raster are reported together. */
  group?: string;
  /** `same` replaces `value` when deciding whether a field changed. */
  fields: { label: string; value: string; same?: string }[];
}

/** An issued state of a spec sheet. */
export interface SpecRevision {
  id: string;
  /** "Rev A", "Rev B" ... unless the author renames it. */
  label: string;
  /** Free text, as printed. */
  date: string;
  /** What changed since the revision before, one line each. Drafted automatically, then the author's to edit. */
  changes: string[];
  /** The sheet as issued, which the next revision is compared against. */
  snapshot: SnapshotItem[];
}

/** A printable content specification covering one or more deliveries (templates). */
export interface SpecSheet {
  id: string;
  title: string;
  /** Deliveries the sheet documents, in print order. Never empty. */
  deliveryIds: string[];
  blocks: SpecBlock[];
  /** What each delivery in a templates block includes. */
  show: { deliveryDiagram: boolean; pixelMap: boolean };
  /** Issued revisions, oldest first. */
  revisions: SpecRevision[];
}

// ---------------------------------------------------------------- project

export interface ProjectSettings extends ScaleContext {
  /** Unit used to display physical sizes in the UI. */
  displayUnit: Unit;
}

/**
 * A surface of the set model set by hand, overriding name matching. A surface is one
 * object's use of one material, so an object with several materials has several.
 */
export interface SurfaceAssignment {
  /** Object name, as exported (a glTF node). */
  object: string;
  /** Material name. */
  material: string;
  /** The screen whose native test pattern the surface shows, or null to show it as authored. */
  screenId: string | null;
}

/**
 * A 3D model of the set, authored elsewhere (typically Blender). Surfaces are shown as
 * exported, with their own materials and textures, except those assigned to a screen,
 * which show that screen's native test pattern. Stored inside the project so a project
 * file, and every HTML spec export, stays a single self-contained file.
 */
export interface SetModel {
  /** Original file name. */
  name: string;
  /** The .glb file, base64 encoded. Empty while the browser autosave is still loading it. */
  data: string;
  meshes: number;
  triangles: number;
  textures: number;
  /** Match surfaces to screens by material or object name. Omitted = on. */
  matchNames?: boolean;
  /** Surfaces set by hand. Omitted = none. */
  surfaces?: SurfaceAssignment[];
}

/** A logo for spec sheets and test patterns, kept inside the project so files and exports stay self-contained. */
export interface Logo {
  /** Original file name. */
  name: string;
  /** PNG data URL. */
  data: string;
  width: number;
  height: number;
  /** Put a dark panel behind it on spec sheets, for a light logo that would vanish on white paper. */
  onDark?: boolean;
}

/**
 * The project file format version. Bump it only when an older build would misread a file
 * written by this one (a field changes meaning, moves or is removed), and add a migration for
 * it in project.ts. New optional fields do not need a bump: older builds ignore them.
 */
export const FORMAT_VERSION = 1;
export const SCHEMA = `screenspro/${FORMAT_VERSION}` as const;

export interface Project {
  schema: typeof SCHEMA;
  name: string;
  settings: ProjectSettings;
  screens: Screen[];
  designRasters: DesignRaster[];
  deliveries: Delivery[];
  specSheets: SpecSheet[];
  /** When set, 3D views show this model instead of the screens' own positions. Configured on the 3D tab. */
  model: SetModel | null;
  /** Shown in spec sheet headers and, optionally, on test patterns. */
  logo: Logo | null;
  /** Where 3D views open, reset to and print from. Set on the 3D tab. Omitted = framed to fit the scene. */
  camera?: ViewCamera;
}

/** An orbit camera around `target`, in the 3D views' meters with y up. Angles in radians. */
export interface ViewCamera {
  /** Turn around the vertical axis; 0 looks along -z from the +z side. */
  yaw: number;
  /** Height above the horizontal, from -0.2 (just below) to 1.55 (nearly straight down). */
  pitch: number;
  /** Distance from the target. */
  dist: number;
  target: [number, number, number];
}
