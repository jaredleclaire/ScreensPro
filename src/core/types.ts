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

interface ScreenBase {
  id: string;
  name: string;
  tags: string[];
  /** Identifying colour, shared by every raster and pattern the screen appears in. */
  color: string;
  notes: string;
}

/** LED wall: resolution and physical size are derived from tile spec x tile count. */
export interface LedScreen extends ScreenBase {
  kind: 'led';
  tile: LedTile;
  cols: number;
  rows: number;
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

// ---------------------------------------------------------------- groups

/**
 * A virtual set of screens. With a rule, membership is computed (and the
 * manual list is ignored); without one, membership is the manual list.
 */
export interface Group {
  id: string;
  name: string;
  screenIds: string[];
  rule: GroupRule | null;
}

/** A screen matches when it satisfies every non-empty condition. */
export interface GroupRule {
  kinds: ScreenKind[];
  /** Matches screens carrying at least one of these tags. */
  tags: string[];
}

// ---------------------------------------------------------------- rasters

export interface DesignEntry {
  screenId: string;
  x: number;
  y: number;
  /** Omitted = density mode at the raster's density. */
  scale?: ScaleSpec;
}

/** Screens at a normalised pixel density, laid out for content production. */
export interface DesignRaster extends ScaleContext {
  id: string;
  name: string;
  /** Fixed pixel size, or null to fit the content. */
  size: Size | null;
  entries: DesignEntry[];
}

export interface DeliveryOverride {
  /** Pack this screen at its design (scaled) size or its native resolution. */
  source?: 'scaled' | 'native';
  /** Prevent the packer from rotating this screen. */
  lockRotation?: boolean;
}

/** A design raster, restricted to a group and packed as tightly as possible. */
export interface Delivery {
  id: string;
  name: string;
  designRasterId: string;
  /** null = every screen in the design raster. */
  groupId: string | null;
  padding: number;
  /** Region coordinates snap to multiples of this many pixels. */
  align: number;
  allowRotation: boolean;
  defaultSource: 'scaled' | 'native';
  overrides: Record<string, DeliveryOverride>;
}

// ---------------------------------------------------------------- spec sheets

export interface SpecField {
  label: string;
  value: string;
}

/** A printable delivery specification for content producers. */
export interface SpecSheet {
  id: string;
  title: string;
  deliveryId: string;
  /** Free-form rows such as frame rate, codec and naming convention. */
  fields: SpecField[];
  notes: string;
  show: { deliveryDiagram: boolean; designDiagram: boolean; screenList: boolean; pixelMap: boolean };
}

// ---------------------------------------------------------------- project

export interface ProjectSettings extends ScaleContext {
  /** Unit used to display physical sizes in the UI. */
  displayUnit: Unit;
}

export const SCHEMA = 'screenspro/1';

export interface Project {
  schema: typeof SCHEMA;
  name: string;
  settings: ProjectSettings;
  screens: Screen[];
  groups: Group[];
  designRasters: DesignRaster[];
  deliveries: Delivery[];
  specSheets: SpecSheet[];
}
