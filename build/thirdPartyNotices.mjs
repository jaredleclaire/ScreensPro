// Vite plugin that writes THIRD-PARTY-NOTICES.txt next to the built files: the name,
// version, license and full license text of every npm package that ends up in the output.
//
// Minifying strips the license comments from bundled code, and licenses such as MIT and
// the SIL Open Font License require their notice to travel with copies, so the build
// ships them as a separate file instead. Shared by the app (vite.config.ts) and the
// website (website/astro.config.mjs). Plain JavaScript so both configs can import it.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.(md|txt))?$/i;
const FILE_NAME = 'THIRD-PARTY-NOTICES.txt';

/** The root folder of the npm package a module id belongs to, or undefined for project code. */
function packageRoot(id) {
  const path = id.replace(/^\0/, '').split('?')[0];
  const at = path.lastIndexOf('/node_modules/');
  if (at < 0) return undefined;
  const rest = path.slice(at + '/node_modules/'.length).split('/');
  const name = rest[0].startsWith('@') ? `${rest[0]}/${rest[1]}` : rest[0];
  return join(path.slice(0, at), 'node_modules', name);
}

function describe(root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const license = pkg.license ?? (pkg.licenses ?? []).map((l) => l.type ?? l).join(' OR ') ?? 'UNKNOWN';
  // Some packages (Pagefind) keep their license texts in a LICENSE folder.
  const files = readdirSync(root)
    .filter((f) => LICENSE_FILE.test(f))
    .sort()
    .flatMap((f) => (statSync(join(root, f)).isDirectory() ? readdirSync(join(root, f)).sort().map((g) => join(f, g)) : [f]));
  const texts = files.filter((f) => statSync(join(root, f)).isFile()).map((f) => readFileSync(join(root, f), 'utf8').trim());
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  if (!texts.length) texts.push(`The package ships no license file. Its license text is in its source repository${repo ? `: ${repo.replace(/^git\+/, '')}` : '.'}`);
  return { name: pkg.name, version: pkg.version, license, texts };
}

/**
 * @param {{ heading: string, environments?: string[], include?: string[] }} options
 *   `heading` opens the file. `environments` limits it to builds whose output is shipped to
 *   browsers (Astro also runs a server build for prerendering, which is not published).
 *   `include` names packages that ship without passing through the JavaScript bundle, such
 *   as fonts loaded only from CSS or files copied in by another tool; they are looked up in
 *   the project's own node_modules.
 */
export function thirdPartyNotices({ heading, environments = ['client'], include = [] }) {
  return {
    name: 'third-party-notices',
    apply: 'build',
    generateBundle(_options, bundle) {
      const env = this.environment?.name;
      if (env && !environments.includes(env)) return;

      const roots = new Set(include.map((name) => join(this.environment?.config?.root ?? process.cwd(), 'node_modules', name)));
      for (const file of Object.values(bundle)) {
        const ids = file.type === 'chunk' ? (file.moduleIds ?? Object.keys(file.modules ?? {})) : [];
        for (const id of ids) {
          const root = packageRoot(id);
          if (root && existsSync(join(root, 'package.json'))) roots.add(root);
        }
      }

      // Nested copies of one package (same name and version) are listed once.
      const seen = new Map();
      for (const root of roots) {
        const info = describe(root);
        if (info.name) seen.set(`${info.name}@${info.version}`, info);
      }
      const packages = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));

      const rule = '-'.repeat(78);
      const body = packages.map((p) =>
        [rule, `${p.name} ${p.version}`, `License: ${p.license}`, '', ...p.texts].join('\n'),
      );
      const source = [heading, '', `${packages.length} packages.`, '', ...body, ''].join('\n');
      this.emitFile({ type: 'asset', fileName: FILE_NAME, source });
    },
  };
}
