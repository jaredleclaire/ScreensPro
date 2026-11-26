import type { Project, Screen } from '../core/types';
import { ensurePatternFont } from './font';
import { buildJobs } from './jobs';
import { loadLogoImage } from './logo';
import { loadOptions, loadShowLogo } from './patternSettings';

/** Longest side of a pattern on the model in the app, and in spec sheets and their HTML exports. */
export const MODEL_PATTERN_SIDE = 2048;
export const SHEET_PATTERN_SIDE = 1024;

/**
 * Each screen's native test pattern, as the Patterns tab draws it (with its switches and
 * logo), scaled down to at most `maxSide` pixels on the long side, as PNG data URLs keyed
 * by screen id. Removed tiles are left transparent, so they show as holes on the model.
 */
export async function nativePatternImages(project: Project, screens: Screen[], maxSide: number): Promise<Record<string, string>> {
  if (!screens.length) return {};
  await ensurePatternFont(screens.map((s) => s.name).join(''));
  const options = loadOptions();
  const logo = project.logo && loadShowLogo() ? await loadLogoImage(project.logo).catch(() => null) : null;
  const jobs = buildJobs(project, {
    ...options,
    transparent: true,
    include: { native: true, 'screen-design': false, design: false, delivery: false, matte: false },
    pattern: { ...options.pattern, logo: logo && project.logo ? { image: logo, width: project.logo.width, height: project.logo.height } : undefined },
  });
  const wanted = new Set(screens.map((s) => `native:${s.id}`));
  const out: Record<string, string> = {};
  for (const job of jobs) {
    if (!wanted.has(job.id) || !(job.width > 0 && job.height > 0)) continue;
    const k = Math.min(1, maxSide / Math.max(job.width, job.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(job.width * k));
    canvas.height = Math.max(1, Math.round(job.height * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    job.draw(ctx, 1 / k);
    out[job.id.slice('native:'.length)] = canvas.toDataURL('image/png');
  }
  return out;
}
