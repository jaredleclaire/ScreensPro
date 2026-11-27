import { demoProject, parseProject } from '../core/project';
import { encodeBase64 } from '../core/scene';
import type { Project, SetModel } from '../core/types';
import demoModelUrl from '../../demo/demo-stage.glb?url';
import demoShow from '../../demo/demo-show.screenspro.json?raw';

/**
 * The demo show's set model (demo/demo-stage.glb, made in Blender from demo/demo-stage.blend),
 * with the counts and surface settings saved in demo/demo-show.screenspro.json. Its screen
 * surfaces are named after the demo screens, so name matching puts each screen's test
 * pattern on them.
 *
 * The file ships with the app as a separate asset and is fetched when the demo opens,
 * so it adds nothing to the app's own code. The counts are checked against the file
 * in demoModel.test.ts.
 */
export const DEMO_MODEL: SetModel = {
  ...(parseProject(demoShow).model ?? { meshes: 0, triangles: 0, textures: 0 }),
  name: 'demo-stage.glb',
  data: '',
};

/** Demo models still waiting for their data, so the store knows to fetch the file rather than read the autosave. */
const waiting = new WeakSet<SetModel>();

/** A fresh demo project, with its set model to follow: pass it to `demoModelData` to fill in. */
export function demoProjectWithModel(): Project {
  const model = { ...DEMO_MODEL };
  waiting.add(model);
  return { ...demoProject(), model };
}

/** Whether a model is the demo model waiting for the bundled file. */
export const isDemoModelWaiting = (model: SetModel | null): boolean => !!model && model.data === '' && waiting.has(model);

/** The bundled demo model, base64 encoded, or null if it cannot be fetched. */
export async function demoModelData(): Promise<string | null> {
  try {
    const res = await fetch(demoModelUrl);
    return res.ok ? encodeBase64(new Uint8Array(await res.arrayBuffer())) : null;
  } catch {
    return null;
  }
}
