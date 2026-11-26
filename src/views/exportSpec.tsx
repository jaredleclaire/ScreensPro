import { renderToStaticMarkup } from 'react-dom/server';
import { revisionStatus } from '../core/revisions';
import type { Project, SpecSheet } from '../core/types';
import sheetCss from '../sheet.css?raw';
import viewerSource from '../viewer/viewer.js?raw';
import { sheetScene, SpecDocument } from './SpecDocument';

const PAGE_CSS = `
html { font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
body { margin: 0; background: #e6e8ec; }
.sheet-wrap { padding: 24px; }
@media print { body { background: #fff; } .sheet-wrap { padding: 0; } }
`;

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** JSON that is safe inside a <script> element. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/**
 * The spec sheet as one stand-alone HTML file: markup, styles, the viewer source and
 * its scene are all inline, so it opens offline and needs no hosting.
 */
export function specHtml(project: Project, sheet: SpecSheet, thumbs: Record<string, string> = {}, patterns: Record<string, string> = {}): string {
  const { scene } = sheetScene(project, sheet, patterns);
  const body = renderToStaticMarkup(<SpecDocument project={project} sheet={sheet} thumbs={thumbs} patterns={patterns} />);
  const hasViewer = body.includes('data-viewer');
  const script = hasViewer ? `<script type="module">\n${viewerSource}\nmountViewer(document.querySelector('[data-viewer]'), ${scriptJson(scene)});\n</script>` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml([sheet.title, revisionStatus(project, sheet)?.name, project.name].filter(Boolean).join(' · '))}</title>
<style>${PAGE_CSS}${sheetCss}</style>
</head>
<body>
<div class="sheet-wrap">${body}</div>
${script}
</body>
</html>
`;
}
