import { nativeRes } from '../core/screen';
import type { Screen } from '../core/types';
import { ensurePatternFont, PATTERN_FONT } from './font';
import { DEFAULT_PATTERN, drawScreenPattern } from './pattern';

/** Largest thumbnail, in image pixels: twice the size it is shown at, so it stays sharp in print. */
const MAX_W = 440;
const MAX_H = 240;

/**
 * Each screen's test pattern as a small PNG data URL, keyed by screen id, for documents
 * that must carry their images inline. The name and sizes are left off the pattern:
 * whatever shows the thumbnail prints them beside it at a readable size.
 */
export async function screenThumbs(screens: Screen[]): Promise<Record<string, string>> {
  await ensurePatternFont();
  const out: Record<string, string> = {};
  for (const screen of screens) {
    const { width, height } = nativeRes(screen);
    if (!(width > 0 && height > 0)) continue;
    const k = Math.min(MAX_W / width, MAX_H / height, 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * k));
    canvas.height = Math.max(1, Math.round(height * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    drawScreenPattern(ctx, screen, width, height, { ...DEFAULT_PATTERN, labels: false, coordinates: false, fontFamily: PATTERN_FONT }, 1 / k, []);
    out[screen.id] = canvas.toDataURL('image/png');
  }
  return out;
}
