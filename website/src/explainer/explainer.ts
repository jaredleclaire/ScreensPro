/**
 * The workflow explainer on the home page.
 *
 * One SVG stage shows the demo show's seven screens. As the reader scrolls through
 * the steps, the same seven rectangles move between "scenes": physical size, native
 * resolution, design resolution, design raster, delivery, mapping and spec sheet.
 *
 * Nothing here is drawn by hand. Sizes come from the app's scale math and the
 * delivery layout comes from the app's packer, imported from src/core.
 */
import { layoutDelivery, newDelivery } from '@core/delivery';
import { newDesignRaster, placeEntries, rasterSize } from '@core/design';
import { demoProject } from '@core/project';
import { designSize, scaleFactor } from '@core/scale';
import { KIND_LABEL, nativeRes, pitchMm, sizeMm } from '@core/screen';
import type { Project, Screen, Size } from '@core/types';

const NS = 'http://www.w3.org/2000/svg';
const VB = { w: 1000, h: 640 };

interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** A screen on the stage: center, unrotated size and rotation in degrees, in viewBox units. */
interface Box {
	cx: number;
	cy: number;
	w: number;
	h: number;
	a: number;
}

interface Scene {
	boxes: Box[];
	/** Second line of each screen's label. */
	subs: string[];
	frame: Rect;
	frameAlpha: number;
	frameLabel: string;
	/** Design-raster outlines and connector lines, used by the mapping scene. */
	ghostAlpha: number;
	/** The spec sheet page behind the screens. */
	paperAlpha: number;
	caption: string;
}

interface Model {
	screens: Screen[];
	scenes: Scene[];
	ghosts: Box[];
	ghostFrame: Rect;
	details: string[];
	paper: PaperText[];
	densityNote: string;
	deliveryNote: string;
}

interface PaperText {
	x: number;
	y: number;
	text: string;
	cls?: string;
	anchor?: 'end';
}

// ------------------------------------------------------------------ helpers

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const px = (s: Size) => `${s.width} × ${s.height}`;
const meters = (s: Size) => `${(s.width / 1000).toFixed(2)} × ${(s.height / 1000).toFixed(2)} m`;

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
	const node = document.createElementNS(NS, name);
	for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
	parent?.appendChild(node);
	return node;
}

/**
 * Lay the demo show out the way the audience sees it: header across the top, the wall
 * in the middle with a portal either side, IMAG screens outside those, and the
 * confidence monitor underneath. Works for any set of sizes, so the same arrangement
 * is used for millimeters, native pixels and design pixels.
 */
function arrange(sizes: Size[], gap: number): Rect[] {
	const [wall, header, portalSL, portalSR, imagL, imagR, conf] = sizes;
	const rowY = header.height + gap;
	// Stage left is the audience's right.
	const row = [imagL, portalSR, wall, portalSL, imagR];
	const xs: number[] = [];
	let x = 0;
	for (const s of row) {
		xs.push(x);
		x += s.width + gap;
	}
	const wallCx = xs[2] + wall.width / 2;
	const rowBottom = rowY + Math.max(...row.map((s) => s.height));
	const rects: Rect[] = [
		{ x: xs[2], y: rowY, ...wall },
		{ x: wallCx - header.width / 2, y: 0, ...header },
		{ x: xs[3], y: rowY, ...portalSL },
		{ x: xs[1], y: rowY, ...portalSR },
		{ x: xs[0], y: rowY, ...imagL },
		{ x: xs[4], y: rowY, ...imagR },
		{ x: wallCx - conf.width / 2, y: rowBottom + gap, ...conf },
	];
	const minX = Math.min(...rects.map((r) => r.x));
	return rects.map((r) => ({ ...r, x: Math.round(r.x - minX), y: Math.round(r.y) }));
}

const bounds = (rects: Rect[]): Size => ({
	width: Math.max(...rects.map((r) => r.x + r.width)),
	height: Math.max(...rects.map((r) => r.y + r.height)),
});

/** Scale rectangles in their own units to sit centered inside `area` of the stage. */
function fit(rects: (Rect & { rotated?: boolean })[], size: Size, area: Rect): { boxes: Box[]; frame: Rect } {
	const k = Math.min(area.width / size.width, area.height / size.height);
	const ox = area.x + (area.width - size.width * k) / 2;
	const oy = area.y + (area.height - size.height * k) / 2;
	return {
		frame: { x: ox, y: oy, width: size.width * k, height: size.height * k },
		boxes: rects.map((r) => ({
			cx: ox + (r.x + r.width / 2) * k,
			cy: oy + (r.y + r.height / 2) * k,
			// A turned screen keeps its own width and height; the rotation swaps them on the stage.
			w: (r.rotated ? r.height : r.width) * k,
			h: (r.rotated ? r.width : r.height) * k,
			a: r.rotated ? 90 : 0,
		})),
	};
}

// ------------------------------------------------------------------ model

const MAIN: Rect = { x: 40, y: 60, width: 920, height: 540 };
const LEFT: Rect = { x: 36, y: 110, width: 400, height: 440 };
const RIGHT: Rect = { x: 564, y: 110, width: 400, height: 440 };
const PAPER: Rect = { x: 180, y: 22, width: 640, height: 596 };
const SLOT: Rect = { x: 204, y: 256, width: 592, height: 268 };

const base = demoProject();

function build(density: number, allowRotation: boolean): Model {
	const project: Project = { ...base, settings: { ...base.settings, density } };
	const { screens, settings } = project;

	const mm = screens.map(sizeMm);
	const native = screens.map(nativeRes);
	const design = screens.map((s) => designSize(s, settings));

	// The design raster and delivery are real project objects, laid out by the app's own code.
	const raster = newDesignRaster('Main stage', settings);
	const designGap = 2 * Math.round(design[0].width * 0.012);
	const designRects = arrange(design, designGap);
	raster.entries = screens.map((s, i) => ({ screenId: s.id, x: designRects[i].x, y: designRects[i].y }));
	const placed = placeEntries(raster, screens);
	const rasterPx = rasterSize(raster, placed);
	project.designRasters = [raster];
	const delivery = { ...newDelivery('Main stage', raster.id), allowRotation };
	project.deliveries = [delivery];
	const layout = layoutDelivery(project, delivery)!;
	const regions = screens.map((s) => layout.regions.find((r) => r.id === s.id)!);
	const packed = regions.map((r) => ({ ...r.dst, rotated: r.rotated }));
	const turned = regions.filter((r) => r.rotated).length;
	const fill = Math.round(layout.fill * 100);

	const mmRects = arrange(mm, 300);
	const nativeRects = arrange(native, Math.round(native[0].width * 0.012));

	const physical = fit(mmRects, bounds(mmRects), MAIN);
	const natives = fit(nativeRects, bounds(nativeRects), MAIN);
	const designed = fit(placed, rasterPx, MAIN);
	const delivered = fit(packed, layout.size, MAIN);
	const mapLeft = fit(placed, rasterPx, LEFT);
	const mapRight = fit(packed, layout.size, RIGHT);
	const onPaper = fit(packed, layout.size, SLOT);

	const none = '';
	const scenes: Scene[] = [
		{ ...physical, subs: mm.map(meters), frameAlpha: 0, frameLabel: none, ghostAlpha: 0, paperAlpha: 0, caption: 'Physical size: the stage as it is built' },
		{ ...natives, subs: native.map(px), frameAlpha: 0, frameLabel: none, ghostAlpha: 0, paperAlpha: 0, caption: 'Native resolution: every pixel drawn the same size' },
		{ ...designed, subs: design.map(px), frameAlpha: 0, frameLabel: none, ghostAlpha: 0, paperAlpha: 0, caption: `Design resolution at ${density} px/in` },
		{ ...designed, subs: placed.map((p) => `${p.x}, ${p.y}`), frameAlpha: 1, frameLabel: `DESIGN RASTER  ${px(rasterPx)}`, ghostAlpha: 0, paperAlpha: 0, caption: `Design raster: ${px(rasterPx)} px` },
		{ ...delivered, subs: regions.map((r) => `${r.dst.x}, ${r.dst.y}`), frameAlpha: 1, frameLabel: `DELIVERY  ${px(layout.size)}`, ghostAlpha: 0, paperAlpha: 0, caption: `Delivery: ${px(layout.size)} px, ${fill}% filled` },
		{ ...mapRight, subs: regions.map(() => none), frameAlpha: 1, frameLabel: `DELIVERY  ${px(layout.size)}`, ghostAlpha: 1, paperAlpha: 0, caption: 'One mapping between the two rasters, exported for every tool' },
		{ ...onPaper, subs: regions.map(() => none), frameAlpha: 1, frameLabel: none, ghostAlpha: 0, paperAlpha: 1, caption: 'Spec sheet: what everyone works from' },
	];

	const details = screens.map((s, i) => {
		const kind = s.kind === 'led' ? `LED, ${s.cols} × ${s.rows} tiles` : KIND_LABEL[s.kind];
		const pct = Math.round(scaleFactor(s, design[i]) * 100);
		return `${s.name} · ${kind} · ${meters(mm[i])} · native ${px(native[i])} · pitch ${pitchMm(s).toFixed(1)} mm · design ${px(design[i])} (${pct}% of native)`;
	});

	// The spec sheet page. Coordinates are stage units.
	const L = PAPER.x + 24;
	const R = PAPER.x + PAPER.width - 24;
	const paper: PaperText[] = [
		{ x: L, y: 54, text: 'Demo show', cls: 'p-title' },
		{ x: L, y: 70, text: 'Content specification', cls: 'p-muted' },
		{ x: R, y: 54, text: 'Rev B', cls: 'p-title', anchor: 'end' },
		{ x: R, y: 70, text: `${density} px/in`, cls: 'p-muted', anchor: 'end' },
		{ x: L, y: 100, text: 'SCREENS', cls: 'p-head' },
		{ x: L, y: 116, text: '#', cls: 'p-muted' },
		{ x: L + 22, y: 116, text: 'Screen', cls: 'p-muted' },
		{ x: L + 250, y: 116, text: 'Size', cls: 'p-muted', anchor: 'end' },
		{ x: L + 370, y: 116, text: 'Native px', cls: 'p-muted', anchor: 'end' },
		{ x: L + 480, y: 116, text: 'Design px', cls: 'p-muted', anchor: 'end' },
		{ x: R, y: 116, text: 'Delivery x, y', cls: 'p-muted', anchor: 'end' },
	];
	screens.forEach((s, i) => {
		const y = 131 + i * 13.5;
		paper.push(
			{ x: L, y, text: String(i + 1) },
			{ x: L + 22, y, text: s.name },
			{ x: L + 250, y, text: meters(mm[i]), anchor: 'end' },
			{ x: L + 370, y, text: px(native[i]), anchor: 'end' },
			{ x: L + 480, y, text: px(design[i]), anchor: 'end' },
			{ x: R, y, text: `${regions[i].dst.x}, ${regions[i].dst.y}`, anchor: 'end' },
		);
	});
	paper.push(
		{ x: L, y: 244, text: `DELIVERY RASTER · MAIN STAGE · ${px(layout.size)}`, cls: 'p-head' },
		{ x: L, y: 552, text: 'REVISIONS', cls: 'p-head' },
		{ x: L, y: 568, text: 'Rev B' },
		{ x: L + 50, y: 568, text: 'Header: 30 to 32 tiles wide. Delivery repacked.' },
		{ x: L, y: 582, text: 'Rev A' },
		{ x: L + 50, y: 582, text: 'First issue.' },
	);

	return {
		screens,
		scenes,
		ghosts: mapLeft.boxes,
		ghostFrame: mapLeft.frame,
		details,
		paper,
		densityNote: `${density} px/in: ${screens[0].name} is ${px(design[0])}, ${Math.round(scaleFactor(screens[0], design[0]) * 100)}% of its native ${px(native[0])}.`,
		deliveryNote: `${px(layout.size)} px, ${fill}% filled${turned ? `, ${turned} screen${turned > 1 ? 's' : ''} turned` : ''}. The design raster is ${px(rasterPx)} px.`,
	};
}

// ------------------------------------------------------------------ stage

function start(root: HTMLElement) {
	const svg = root.querySelector<SVGSVGElement>('svg.stage')!;
	const readout = root.querySelector<HTMLElement>('[data-readout]')!;
	const steps = [...root.querySelectorAll<HTMLElement>('[data-step]')];
	const dots = [...root.querySelectorAll<HTMLButtonElement>('[data-dot]')];
	const densityInput = root.querySelector<HTMLInputElement>('[data-density]')!;
	const densityOut = root.querySelector<HTMLElement>('[data-density-out]')!;
	const rotateInput = root.querySelector<HTMLInputElement>('[data-rotate]')!;
	const deliveryOut = root.querySelector<HTMLElement>('[data-delivery-out]')!;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	const narrow = matchMedia('(max-width: 900px)');

	let model = build(Number(densityInput.value), rotateInput.checked);
	let hovered = -1;
	let caption = '';

	// Layers, back to front.
	const paperLayer = el('g', { class: 'paper' }, svg);
	const paperRect = el('rect', { ...rectAttrs(PAPER), rx: 4, class: 'paper-page' }, paperLayer);
	void paperRect;
	const paperText = el('g', {}, paperLayer);
	const ghostLayer = el('g', { class: 'ghosts' }, svg);
	const ghostFrame = el('rect', { class: 'frame' }, ghostLayer);
	const ghostLabel = el('text', { class: 'frame-label' }, ghostLayer);
	const linkLayer = el('g', { class: 'links' }, svg);
	const frame = el('rect', { class: 'frame' }, svg);
	const frameLabel = el('text', { class: 'frame-label' }, svg);
	const screenLayer = el('g', {}, svg);

	const parts = model.screens.map((s, i) => {
		const ghost = el('rect', { class: 'ghost', stroke: s.color }, ghostLayer);
		const link = el('line', { class: 'link', stroke: s.color }, linkLayer);
		const g = el('g', { class: 'screen', tabindex: 0, role: 'img', 'aria-label': model.details[i] }, screenLayer);
		const body = el('g', {}, g);
		el('rect', { x: 0, y: 0, width: 1, height: 1, fill: s.color, class: 'face' }, body);
		// Tile lines: real tiles for LED, roughly square cells for the rest.
		const cols = s.kind === 'led' ? s.cols : Math.round((8 * nativeRes(s).width) / nativeRes(s).height);
		const rows = s.kind === 'led' ? s.rows : 8;
		let d = '';
		for (let c = 1; c < cols; c++) d += `M${c / cols} 0V1`;
		for (let r = 1; r < rows; r++) d += `M0 ${r / rows}H1`;
		const grid = el('path', { d, class: 'tiles' }, body);
		const label = el('g', { class: 'label' }, g);
		const name = el('text', { class: 'name' }, label);
		name.textContent = s.name;
		const sub = el('text', { class: 'sub' }, label);
		const enter = () => {
			hovered = i;
			g.classList.add('hot');
			showReadout();
		};
		const leave = () => {
			if (hovered === i) hovered = -1;
			g.classList.remove('hot');
			showReadout();
		};
		g.addEventListener('pointerenter', enter);
		g.addEventListener('pointerleave', leave);
		g.addEventListener('focus', enter);
		g.addEventListener('blur', leave);
		return { g, body, grid, label, name, sub, ghost, link, cols, rows };
	});

	function rectAttrs(r: Rect) {
		return { x: r.x, y: r.y, width: r.width, height: r.height };
	}
	function setRect(node: SVGElement, r: Rect) {
		node.setAttribute('x', r.x.toFixed(2));
		node.setAttribute('y', r.y.toFixed(2));
		node.setAttribute('width', r.width.toFixed(2));
		node.setAttribute('height', r.height.toFixed(2));
	}

	function showReadout() {
		readout.textContent = hovered >= 0 ? model.details[hovered] : caption;
		readout.classList.toggle('detail', hovered >= 0);
	}

	/** Everything that depends on the model but not on scroll position. */
	function applyModel() {
		paperText.replaceChildren();
		for (const t of model.paper) {
			const node = el('text', { x: t.x, y: t.y, class: t.cls ?? 'p-row', ...(t.anchor ? { 'text-anchor': 'end' } : {}) }, paperText);
			node.textContent = t.text;
		}
		model.ghosts.forEach((b, i) => setRect(parts[i].ghost, { x: b.cx - b.w / 2, y: b.cy - b.h / 2, width: b.w, height: b.h }));
		setRect(ghostFrame, model.ghostFrame);
		ghostLabel.setAttribute('x', String(model.ghostFrame.x));
		ghostLabel.setAttribute('y', String(model.ghostFrame.y - 9));
		ghostLabel.textContent = model.scenes[3].frameLabel;
		parts.forEach((p, i) => p.g.setAttribute('aria-label', model.details[i]));
		densityOut.textContent = model.densityNote;
		deliveryOut.textContent = model.deliveryNote;
	}

	/** Position along the steps: 0 at the first step, 1 at the second, fractions between. */
	function position(): number {
		const mid = innerHeight * (narrow.matches ? 0.72 : 0.5);
		const centers = steps.map((s) => {
			const r = s.getBoundingClientRect();
			return r.top + r.height / 2;
		});
		if (mid <= centers[0]) return 0;
		for (let i = 0; i < centers.length - 1; i++) {
			if (mid <= centers[i + 1]) return i + (mid - centers[i]) / (centers[i + 1] - centers[i]);
		}
		return centers.length - 1;
	}

	function render() {
		const t = position();
		const last = model.scenes.length - 1;
		const i = Math.min(Math.floor(t), last);
		const f = t - i;
		// Hold each scene for the middle of its step and move during the hand-over.
		const e = reduced.matches ? (f < 0.5 ? 0 : 1) : smooth(clamp((f - 0.2) / 0.6));
		const A = model.scenes[i];
		const B = model.scenes[Math.min(i + 1, last)];
		const near = e < 0.5 ? A : B;
		const textAlpha = smooth(Math.abs(2 * e - 1));
		// Stage units per CSS pixel, so labels stay a readable size however small the stage is drawn.
		const u = VB.w / (svg.clientWidth || VB.w);

		parts.forEach((p, n) => {
			const a = A.boxes[n];
			const b = B.boxes[n];
			const box: Box = { cx: lerp(a.cx, b.cx, e), cy: lerp(a.cy, b.cy, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e), a: lerp(a.a, b.a, e) };
			p.g.setAttribute('transform', `translate(${box.cx.toFixed(2)} ${box.cy.toFixed(2)}) rotate(${box.a.toFixed(2)})`);
			p.body.setAttribute('transform', `scale(${box.w.toFixed(3)} ${box.h.toFixed(3)}) translate(-0.5 -0.5)`);
			const cell = Math.min(box.w / p.cols, box.h / p.rows);
			p.grid.setAttribute('opacity', clamp((cell - 3) / 5).toFixed(2));

			// Label: along the long side, like the app's test patterns; hidden when it cannot fit.
			const tall = box.h > box.w * 1.5;
			const long = tall ? box.h : box.w;
			const short = tall ? box.w : box.h;
			const text = model.screens[n].name;
			let size = Math.min(13 * u, short * 0.42, (long - 8) / (text.length * 0.56));
			if (size < 6.5 * u) size = 0;
			const subSize = Math.min(10.5 * u, size * 0.82);
			const subText = near.subs[n];
			const showSub = size > 0 && subText !== '' && short >= size + subSize * 1.9 && subText.length * subSize * 0.62 <= long - 8;
			p.label.setAttribute('transform', tall ? 'rotate(-90)' : '');
			p.label.setAttribute('opacity', size ? '1' : '0');
			p.name.setAttribute('font-size', size.toFixed(2));
			p.name.setAttribute('y', (showSub ? -subSize * 0.3 : size * 0.35).toFixed(2));
			p.sub.textContent = subText;
			p.sub.setAttribute('font-size', subSize.toFixed(2));
			p.sub.setAttribute('y', (subSize * 1.05).toFixed(2));
			p.sub.setAttribute('opacity', showSub ? textAlpha.toFixed(2) : '0');

			const linkAlpha = lerp(A.ghostAlpha, B.ghostAlpha, e);
			const gb = model.ghosts[n];
			p.link.setAttribute('x1', gb.cx.toFixed(2));
			p.link.setAttribute('y1', gb.cy.toFixed(2));
			p.link.setAttribute('x2', box.cx.toFixed(2));
			p.link.setAttribute('y2', box.cy.toFixed(2));
			p.link.setAttribute('opacity', (linkAlpha * 0.9).toFixed(2));
		});

		const fr: Rect = {
			x: lerp(A.frame.x, B.frame.x, e),
			y: lerp(A.frame.y, B.frame.y, e),
			width: lerp(A.frame.width, B.frame.width, e),
			height: lerp(A.frame.height, B.frame.height, e),
		};
		setRect(frame, fr);
		frame.setAttribute('opacity', lerp(A.frameAlpha, B.frameAlpha, e).toFixed(2));
		frameLabel.setAttribute('x', fr.x.toFixed(2));
		frameLabel.setAttribute('y', (fr.y - 6 * u).toFixed(2));
		frameLabel.setAttribute('font-size', (10.5 * u).toFixed(2));
		ghostLabel.setAttribute('y', (model.ghostFrame.y - 6 * u).toFixed(2));
		ghostLabel.setAttribute('font-size', (10.5 * u).toFixed(2));
		frameLabel.textContent = near.frameLabel;
		frameLabel.setAttribute('opacity', (near.frameAlpha * textAlpha).toFixed(2));
		ghostLayer.setAttribute('opacity', lerp(A.ghostAlpha, B.ghostAlpha, e).toFixed(2));
		paperLayer.setAttribute('opacity', lerp(A.paperAlpha, B.paperAlpha, e).toFixed(2));

		caption = near.caption;
		if (hovered < 0) showReadout();

		const active = Math.min(Math.round(t), last);
		steps.forEach((s, n) => s.classList.toggle('active', n === active));
		dots.forEach((d, n) => {
			d.classList.toggle('active', n === active);
			d.classList.toggle('done', n < active);
			if (n === active) d.setAttribute('aria-current', 'step');
			else d.removeAttribute('aria-current');
		});
	}

	let queued = false;
	const schedule = () => {
		if (queued) return;
		queued = true;
		requestAnimationFrame(() => {
			queued = false;
			render();
		});
	};

	const rebuild = () => {
		model = build(Number(densityInput.value), rotateInput.checked);
		applyModel();
		render();
	};

	densityInput.addEventListener('input', rebuild);
	rotateInput.addEventListener('change', rebuild);
	dots.forEach((d, n) => d.addEventListener('click', () => steps[n].scrollIntoView({ block: 'center', behavior: reduced.matches ? 'auto' : 'smooth' })));
	addEventListener('scroll', schedule, { passive: true });
	addEventListener('resize', schedule);

	svg.setAttribute('viewBox', `0 0 ${VB.w} ${VB.h}`);
	applyModel();
	render();
	root.classList.add('ready');
}

const root = document.querySelector<HTMLElement>('[data-explainer]');
if (root) start(root);
