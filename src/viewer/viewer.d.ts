/** A screen as the viewer draws it: meters and degrees, positioned by the center of its bottom edge. */
export interface ViewerScreen {
  name: string;
  color: string;
  w: number;
  h: number;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  /** Removed tiles, cut out of the face: fractions of its width and height from the top-left as the audience sees it. */
  holes?: { x: number; y: number; w: number; h: number }[];
}

export interface ViewerScene {
  screens: ViewerScreen[];
  /** A .glb set model, as bytes or base64. Drawn as authored. */
  model?: string | Uint8Array;
}

export interface GlbStats {
  meshes: number;
  triangles: number;
  textures: number;
}

/** Decoded model. Only the parts the app reads are typed. */
export interface Glb {
  prims: { positions: Float32Array; normals: Float32Array; uvs: Float32Array | null; indices: Uint32Array | null; world: Float32Array; material: { base: number[]; emissive: number[]; baseTex: unknown; emissiveTex: unknown } }[];
  images: ({ mime: string; bytes: Uint8Array } | null)[];
  bounds: { min: number[]; max: number[] };
  stats: GlbStats;
  warnings: string[];
}

export function decodeBase64(text: string): Uint8Array;
/** Throws an Error with a readable message for files the viewer cannot show. */
export function readGlb(bytes: Uint8Array): Glb;

type Vec3 = [number, number, number];

export function screenMatrix(s: ViewerScreen): Float32Array;
export function transform(m: Float32Array, p: Vec3): Vec3;
export function screenCorners(s: ViewerScreen): Vec3[];
export function sceneBounds(scene: ViewerScene): { min: Vec3; max: Vec3 };
export function mountViewer(host: HTMLElement, scene: ViewerScene): { destroy(): void };
