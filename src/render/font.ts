import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';

/**
 * Pattern text is set in JetBrains Mono (SIL Open Font License), bundled with
 * the app so every machine renders identical images.
 */
export const PATTERN_FONT = '"JetBrains Mono", ui-monospace, monospace';

const BASE_TEXT = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ×·,.-';

/**
 * Canvas text silently falls back to another font unless the real one has
 * finished loading, so wait for both weights before drawing. Pass the text
 * that will be drawn (screen names) so the right character subsets load too.
 */
export async function ensurePatternFont(text = ''): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const sample = BASE_TEXT + text;
  await Promise.all([500, 700].map((weight) => document.fonts.load(`${weight} 16px ${PATTERN_FONT}`, sample)));
}
