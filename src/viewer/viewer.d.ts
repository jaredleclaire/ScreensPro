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
  /** A picture for the face in place of the name card, such as the screen's test pattern. Transparent where tiles are removed. */
  image?: TexImageSource;
}

/** A surface of the set model that shows an image in place of its material. */
export interface ViewerSurface {
  object: string;
  material: string;
  /** Image URL, usually a PNG data URL, mapped onto the surface's UVs with v = 0 at the top. */
  image: string;
}

export interface ViewerScene {
  screens: ViewerScreen[];
  /** A .glb set model, as bytes or base64. Drawn as authored, apart from `surfaces`. */
  model?: string | Uint8Array;
  surfaces?: ViewerSurface[];
  /** The box the camera frames at the start and on reset, in meters. Omitted = the whole scene. */
  frame?: { min: [number, number, number]; max: [number, number, number] };
  /** The view at the start, on reset and in print, in place of framing `frame`. */
  camera?: ViewerCamera;
  /** Background color as #rrggbb. Omitted = DEFAULT_BACKGROUND. */
  background?: string;
}

export const DEFAULT_BACKGROUND: string;

/** An orbit camera around `target`, in meters with y up. Angles in radians. */
export interface ViewerCamera {
  yaw: number;
  pitch: number;
  dist: number;
  target: [number, number, number];
}

export interface GlbStats {
  meshes: number;
  triangles: number;
  textures: number;
}

/** Decoded model. Only the parts the app reads are typed. */
export interface Glb {
  prims: { object: string; positions: Float32Array; normals: Float32Array; uvs: Float32Array | null; indices: Uint32Array | null; world: Float32Array; material: { name: string; base: number[]; emissive: number[]; baseTex: unknown; emissiveTex: unknown } }[];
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
export interface ViewerHandle {
  /** Replace the surfaces showing images. The camera stays where it is. */
  setSurfaces(surfaces: ViewerSurface[] | undefined): void;
  /** Turn the camera slowly around the stage until it is moved by hand. Off by default. */
  setSpin(on: boolean): void;
  /** Where the camera is now. Null when the browser has no WebGL 2. */
  getCamera(): ViewerCamera | null;
  /** Change the view used on reset and in print; undefined = framed to fit. A view not yet moved by hand goes there. */
  setHome(camera: ViewerCamera | undefined): void;
  /** Change the background color, #rrggbb; undefined = DEFAULT_BACKGROUND. */
  setBackground(color: string | undefined): void;
  destroy(): void;
}

export function mountViewer(host: HTMLElement, scene: ViewerScene): ViewerHandle;
