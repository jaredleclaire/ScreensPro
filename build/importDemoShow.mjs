// Makes a project saved from the app the demo show.
//
//   npm run demo:import -- path/to/Show.screenspro.json
//
// The set model inside the file is written to demo/demo-stage.glb, which ships as its own
// asset and is fetched only when the demo opens. The rest of the project, with the model's
// data left empty, goes to demo/demo-show.screenspro.json, which the app reads as its demo.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) {
  console.error('Usage: npm run demo:import -- path/to/Show.screenspro.json');
  process.exit(1);
}

const project = JSON.parse(readFileSync(src, 'utf8'));
if (typeof project.schema !== 'string' || !project.schema.startsWith('screenspro/')) {
  console.error(`${src} is not a ScreensPro project`);
  process.exit(1);
}
if (!project.model || typeof project.model.data !== 'string' || project.model.data === '') {
  console.error(`${src} has no set model. Load the model on the 3D tab, then Save again.`);
  process.exit(1);
}

const demo = (name) => fileURLToPath(new URL(`../demo/${name}`, import.meta.url));
const glb = Buffer.from(project.model.data, 'base64');
writeFileSync(demo('demo-stage.glb'), glb);
project.model = { ...project.model, name: 'demo-stage.glb', data: '' };
writeFileSync(demo('demo-show.screenspro.json'), `${JSON.stringify(project, null, 2)}\n`);

console.log(`Demo show: "${project.name}", ${project.screens?.length ?? 0} screens, set model ${(glb.length / 1024).toFixed(0)} KB.`);
console.log('Run npm test to check the model still has a surface for every screen.');
