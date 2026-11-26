import { transform, type Glb } from '../viewer/viewer.js';

/** The front view of the set model as a picture, placed in front-view millimeters. */
export interface FrontPicture {
  /** Object URL of a PNG; revoke it when done. */
  url: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** One triangle of the model as the front view draws it: millimeters, +Y up. */
export interface FrontTriangle {
  points: [number, number, number, number, number, number];
  /** CSS color. */
  color: string;
  /** Depth of its center, for drawing back to front. */
  z: number;
}

/** Longest side of the picture, in pixels. */
export const FRONT_PICTURE_SIDE = 4096;

const hex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

function parseHex(color: string): number[] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255) : null;
}

/**
 * Every triangle of the model seen from the front, farthest first. A surface showing a
 * screen is drawn in that screen's color (`screenColor`, by object and material), the rest
 * in their material's color. Each triangle is shaded by how squarely it faces the front,
 * so faces turned away read darker and the set's shape stays legible.
 */
export function frontTriangles(glb: Glb, screenColor: (object: string, material: string) => string | undefined): FrontTriangle[] {
  const out: FrontTriangle[] = [];
  for (const p of glb.prims) {
    const own = screenColor(p.object, p.material.name);
    const rgb = (own && parseHex(own)) || p.material.base.slice(0, 3).map((v, i) => v + p.material.emissive[i]);
    const count = p.indices ? p.indices.length : p.positions.length / 3;
    const at = (i: number) => {
      const v = p.indices ? p.indices[i] : i;
      return transform(p.world, [p.positions[v * 3], p.positions[v * 3 + 1], p.positions[v * 3 + 2]]);
    };
    for (let i = 0; i + 2 < count; i += 3) {
      const a = at(i);
      const b = at(i + 1);
      const c = at(i + 2);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const len = Math.hypot(n[0], n[1], n[2]);
      if (!len) continue;
      const shade = 0.4 + 0.6 * Math.abs(n[2] / len);
      out.push({
        points: [a[0] * 1000, a[1] * 1000, b[0] * 1000, b[1] * 1000, c[0] * 1000, c[1] * 1000],
        color: hex(rgb.map((v) => v * shade)),
        z: (a[2] + b[2] + c[2]) / 3,
      });
    }
  }
  return out.sort((x, y) => x.z - y.z);
}

/** Draw the model's front view as a PNG, fitted to FRONT_PICTURE_SIDE on its longest side. */
export async function drawFrontPicture(glb: Glb, screenColor: (object: string, material: string) => string | undefined): Promise<FrontPicture | null> {
  const left = glb.bounds.min[0] * 1000;
  const right = glb.bounds.max[0] * 1000;
  const bottom = glb.bounds.min[1] * 1000;
  const top = glb.bounds.max[1] * 1000;
  const width = right - left;
  const height = top - bottom;
  if (!(width > 0 && height > 0)) return null;
  const k = FRONT_PICTURE_SIDE / Math.max(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * k));
  canvas.height = Math.max(1, Math.round(height * k));
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.lineJoin = 'round';
  g.lineWidth = 1;
  for (const t of frontTriangles(glb, screenColor)) {
    const [ax, ay, bx, by, cx, cy] = t.points;
    g.beginPath();
    g.moveTo((ax - left) * k, (top - ay) * k);
    g.lineTo((bx - left) * k, (top - by) * k);
    g.lineTo((cx - left) * k, (top - cy) * k);
    g.closePath();
    g.fillStyle = t.color;
    g.strokeStyle = t.color;
    // The stroke covers the hairline seams antialiasing leaves between neighbors.
    g.fill();
    g.stroke();
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ? { url: URL.createObjectURL(blob), left, top, width, height } : null;
}
