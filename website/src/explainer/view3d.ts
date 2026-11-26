/**
 * The 3D step of the workflow explainer: the app's own viewer (src/viewer/viewer.js),
 * the one the 3D tab, spec sheets and their HTML exports use.
 *
 * It stands the demo show's screens at their positions, each showing its native test
 * pattern as the app draws it. To show a set model instead, put a .glb at
 * website/public/demo-set.glb and rebuild: the page then points the viewer at it and
 * the model is shown as authored.
 */
import { demoProject } from '@core/project';
import { sceneFor } from '@core/scene';
import type { Screen } from '@core/types';
import { ensurePatternFont } from '../../../src/render/font';
import { buildJobs } from '../../../src/render/jobs';
import { DEFAULT_OPTIONS } from '../../../src/render/patternSettings';
import { mountViewer, type ViewerHandle, type ViewerScene } from '@viewer/viewer.js';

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

async function loadModel(url: string): Promise<Uint8Array | null> {
	try {
		const res = await fetch(url);
		// A missing file can come back as an HTML "not found" page, so check the type as well.
		if (res.ok && !(res.headers.get('content-type') ?? '').includes('html')) return new Uint8Array(await res.arrayBuffer());
	} catch {
		// No model: fall back to the placed screens.
	}
	return null;
}

/** The scene for the 3D step: the set model when there is one, otherwise the placed screens with their patterns. */
export async function stageScene(screens: Screen[], modelUrl: string | undefined): Promise<ViewerScene> {
	const model = modelUrl ? await loadModel(modelUrl) : null;
	if (model) return { screens: [], model };
	const { scene } = sceneFor(screens);
	const images = await patterns(screens).catch(() => new Map<string, HTMLCanvasElement>());
	const placed = screens.filter((s) => s.placement);
	return { screens: scene.screens.map((v, i) => ({ ...v, image: images.get(placed[i].id) })) };
}

export async function mountStage(host: HTMLElement, screens: Screen[], modelUrl: string | undefined): Promise<ViewerHandle> {
	return mountViewer(host, await stageScene(screens, modelUrl));
}
