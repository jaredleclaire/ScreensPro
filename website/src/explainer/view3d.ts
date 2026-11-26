/**
 * The 3D view section on the home page: the app's own viewer (src/viewer/viewer.js),
 * the one spec sheets and their HTML exports use.
 *
 * It shows the demo show's screens by their positions. To show a set model instead,
 * put a .glb at website/public/demo-set.glb and rebuild: the page then points the
 * viewer at it and the model is shown as authored, exactly as the app would.
 */
import { demoProject } from '@core/project';
import { sceneFor } from '@core/scene';
import { mountViewer, type ViewerScene } from '@viewer/viewer.js';

async function loadScene(modelUrl: string | undefined): Promise<ViewerScene> {
	if (!modelUrl) return sceneFor(demoProject().screens).scene;
	try {
		const res = await fetch(modelUrl);
		// A missing file can come back as an HTML "not found" page, so check the type as well.
		if (res.ok && !(res.headers.get('content-type') ?? '').includes('html')) {
			return { screens: [], model: new Uint8Array(await res.arrayBuffer()) };
		}
	} catch {
		// No model: fall through to the placed screens.
	}
	return sceneFor(demoProject().screens).scene;
}

const host = document.querySelector<HTMLElement>('[data-view3d] [data-viewer]');
if (host) {
	// Start the viewer only when the section is about to scroll into view.
	const seen = new IntersectionObserver(
		(entries) => {
			if (!entries.some((e) => e.isIntersecting)) return;
			seen.disconnect();
			void loadScene(host.dataset.model).then((scene) => mountViewer(host, scene));
		},
		{ rootMargin: '400px' },
	);
	seen.observe(host);
}
