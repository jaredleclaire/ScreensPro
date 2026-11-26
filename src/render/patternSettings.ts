// The Patterns tab's options, kept in the browser so they survive switching tabs and
// reloading. Other views that draw test patterns (the 3D tab) read them too, so a pattern
// looks the same wherever it appears.

import { PATTERN_FONT } from './font';
import type { JobOptions } from './jobs';
import { DEFAULT_PATTERN } from './pattern';

export const DEFAULT_OPTIONS: JobOptions = {
  pattern: { ...DEFAULT_PATTERN, fontFamily: PATTERN_FONT },
  transparent: true,
  version: 1,
  include: { native: true, 'screen-design': true, design: true, delivery: true, matte: false },
};

export const OPTIONS_KEY = 'screenspro.patternOptions';
/** Whether the logo is drawn on patterns: 'false' when unticked, otherwise on. */
export const SHOW_LOGO_KEY = 'screenspro.patternLogo';

export function loadShowLogo(): boolean {
  try {
    return localStorage.getItem(SHOW_LOGO_KEY) !== 'false';
  } catch {
    return true;
  }
}

/**
 * The options as last left, kept in the browser so they survive switching tabs and
 * reloading. Only known switches of the right type are taken from what was saved, so
 * an option added later starts at its default.
 */
export function loadOptions(): JobOptions {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return DEFAULT_OPTIONS;
    const o = saved as Record<string, unknown>;
    const flags = <T extends object>(defaults: T, from: unknown): T => {
      const out = { ...defaults };
      if (typeof from === 'object' && from !== null)
        for (const key of Object.keys(defaults) as (keyof T)[]) {
          const v = (from as Record<string, unknown>)[key as string];
          if (typeof defaults[key] === 'boolean' && typeof v === 'boolean') out[key] = v as T[keyof T];
        }
      return out;
    };
    return {
      pattern: flags(DEFAULT_OPTIONS.pattern, o.pattern),
      include: flags(DEFAULT_OPTIONS.include, o.include),
      transparent: typeof o.transparent === 'boolean' ? o.transparent : DEFAULT_OPTIONS.transparent,
      version: typeof o.version === 'number' && Number.isInteger(o.version) && o.version >= 0 ? o.version : DEFAULT_OPTIONS.version,
    };
  } catch {
    return DEFAULT_OPTIONS;
  }
}
