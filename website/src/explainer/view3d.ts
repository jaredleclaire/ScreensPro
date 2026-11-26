/**
 * The 3D step of the workflow explainer: the app's own viewer (src/viewer/viewer.js),
 * the one the 3D tab, spec sheets and their HTML exports use.
 *
 * It shows the demo show's set model (demo/demo-stage.glb, the one the app's demo
 * opens with). Its screen surfaces are named after the screens, so the app's name
 * matching puts each screen's native test pattern on them, as the 3D tab does. If the
 * model cannot be fetched, the screens stand at their positions instead.
 */
import { demoProject } from '@core/project';
import { sceneFor } from '@core/scene';
import { modelSurfaces, resolveSurfaces, viewerSurfaces } from '@core/surfaces';
import type { Screen } from '@core/types';
import { ensurePatternFont } from '../../../src/render/font';
import { buildJobs } from '../../../src/render/jobs';
import { DEFAULT_OPTIONS } from '../../../src/render/patternSettings';
import { mountViewer, readGlb, transform, type Glb, type ViewerHandle, type ViewerScene } from '@viewer/viewer.js';
import demoModelUrl from '../../../demo/demo-stage.glb?url';

/** Longest side of a pattern on a screen face: plenty for a viewer this size. */
const PATTERN_SIDE = 1024;

/** Each screen's native test pattern with the app's default switches, keyed by screen id. */
async function patterns(screens: Screen[]): Promise<Map<string, HTMLCanvasElement>> {
	await ensurePatternFont(screens.map((s) => s.name).join(''));
	const project = { ...demoProject(), screens, logo: null };
	const jobs = buildJobs(project, {
		...DEFAULT_OPTIONS,
		transparent: true,
		include: { native: true, 'screen-design': false, design: false, delivery: false, matte: false },
	});
	const out = new Map<string, HTMLCanvasElement>();
	for (const job of jobs) {
		if (!job.id.startsWith('native:') || !(job.width > 0 && job.height > 0)) continue;
		const k = Math.min(1, PATTERN_SIDE / Math.max(job.width, job.height));
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(job.width * k));
		canvas.height = Math.max(1, Math.round(job.height * k));
		const ctx = canvas.getContext('2d');
		if (!ctx) continue;
		ctx.setTransform(k, 0, 0, k, 0, 0);
		job.draw(ctx, 1 / k);
		out.set(job.id.slice('native:'.length), canvas);
	}
	return out;
}

async function loadModel(): Promise<Uint8Array | null> {
	try {
		const res = await fetch(demoModelUrl);
		if (res.ok) return new Uint8Array(await res.arrayBuffer());
	} catch {
		// No model: fall back to the placed screens.
	}
	return null;
}

/** The box around the surfaces showing screens, so the camera frames the screens rather than the whole venue floor. */
function screensBox(glb: Glb, objects: Set<string>): ViewerScene['frame'] {
	const min: [number, number, number] = [Infinity, Infinity, Infinity];
	const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
	for (const p of glb.prims) {
		if (!objects.has(p.object)) continue;
		for (let i = 0; i < p.positions.length; i += 3) {
			const v = transform(p.world, [p.positions[i], p.positions[i + 1], p.positions[i + 2]]);
			for (let k = 0; k < 3; k++) {
				min[k] = Math.min(min[k], v[k]);
				max[k] = Math.max(max[k], v[k]);
			}
		}
	}
	// Down to the floor, so the stage the screens stand on is in the picture too.
	min[1] = Math.min(min[1], 0);
	return Number.isFinite(min[0]) ? { min, max } : undefined;
}

let model: Promise<Uint8Array | null> | null = null;

/** The scene for the 3D step: the set model with the patterns on its screen surfaces, or else the placed screens with theirs. */
export async function stageScene(screens: Screen[]): Promise<ViewerScene> {
	model ??= loadModel();
	const [bytes, images] = await Promise.all([model, patterns(screens).catch(() => new Map<string, HTMLCanvasElement>())]);
	if (bytes) {
		try {
			const glb = readGlb(bytes);
			const resolved = resolveSurfaces(modelSurfaces(glb), screens, {});
			const urls = Object.fromEntries([...images].map(([id, canvas]) => [id, canvas.toDataURL('image/png')]));
			const frame = screensBox(glb, new Set(resolved.filter((r) => r.screenId).map((r) => r.object)));
			return { screens: [], model: bytes, surfaces: viewerSurfaces(resolved, urls), ...(frame ? { frame } : {}) };
		} catch {
			// An unreadable model: fall through to the placed screens.
		}
	}
	const { scene } = sceneFor(screens);
	const placed = screens.filter((s) => s.placement);
	return { screens: scene.screens.map((v, i) => ({ ...v, image: images.get(placed[i].id) })) };
}

export async function mountStage(host: HTMLElement, screens: Screen[]): Promise<ViewerHandle> {
	return mountViewer(host, await stageScene(screens));
}
