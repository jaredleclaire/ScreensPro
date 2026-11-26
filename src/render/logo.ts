import type { Logo } from '../core/types';

/** Longest side a stored logo keeps. Larger files are scaled down so the project stays small enough to autosave. */
export const LOGO_MAX_SIDE = 800;

function decode(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The image could not be read.'));
    img.src = src;
  });
}

/** Whether the visible part of an image is light enough to be lost on white paper. */
export function isLight(rgba: Uint8ClampedArray): boolean {
  let weight = 0;
  let luma = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    weight += a;
    luma += a * (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]);
  }
  return weight > 0 && luma / weight > 200;
}

/** Read an image file as a logo: a PNG data URL, transparency kept, no larger than LOGO_MAX_SIDE. */
export async function readLogo(file: File): Promise<Logo> {
  const url = URL.createObjectURL(file);
  try {
    const img = await decode(url);
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('The image has no size.');
    const k = Math.min(1, LOGO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create a drawing surface.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // A white-on-transparent logo starts with the dark panel on; the author can turn it off.
    const onDark = isLight(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
    return { name: file.name, data: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, ...(onDark ? { onDark } : {}) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The logo as an image a canvas can draw. */
export const loadLogoImage = (logo: Logo): Promise<HTMLImageElement> => decode(logo.data);
