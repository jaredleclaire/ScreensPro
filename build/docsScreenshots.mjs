// Captures the screenshots used in the documentation, from the app running on the demo show.
//
//   npm run docs:screenshots
//
// Starts the app's dev server, opens it in a headless Chrome (or Edge) through the DevTools
// protocol, clicks through the tabs and writes PNGs to website/src/assets/screenshots/.
// Needs no packages beyond the app's own: Chrome is driven over a plain WebSocket.
//
// Set CHROME_PATH to use a browser somewhere other than the usual install locations.
// Pass shot names to capture only those, e.g. `npm run docs:screenshots -- design delivery`.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { SHOTS } from './docsShots.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = process.env.OUT_DIR ?? join(root, 'website/src/assets/screenshots');

const VIEWPORT = { width: 1280, height: 800, deviceScaleFactor: 2 };
const COLOR_SCHEME = 'dark';

const BROWSERS = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter(Boolean);

const only = process.argv.slice(2);
const shots = only.length ? SHOTS.filter((s) => only.includes(s.name)) : SHOTS;
if (!shots.length) throw new Error(`No shots named ${only.join(', ')}. Known: ${SHOTS.map((s) => s.name).join(', ')}`);

const browserPath = BROWSERS.find((p) => existsSync(p));
if (!browserPath) throw new Error('No Chrome, Chromium or Edge found. Set CHROME_PATH.');

const server = await createServer({ root, logLevel: 'warn', server: { port: 0, strictPort: false } });
await server.listen();
const appUrl = server.resolvedUrls.local[0];

const profile = mkdtempSync(join(tmpdir(), 'screenspro-shots-'));
const chrome = spawn(
  browserPath,
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--force-color-profile=srgb',
    '--font-render-hinting=none',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);

let failed = false;
try {
  const wsUrl = await new Promise((resolve, reject) => {
    let err = '';
    const timer = setTimeout(() => reject(new Error(`Browser did not start:\n${err}`)), 20000);
    chrome.stderr.on('data', (d) => {
      err += d;
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(err);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    chrome.on('exit', (code) => reject(new Error(`Browser exited (${code}):\n${err}`)));
  });

  const cdp = await connect(wsUrl);
  mkdirSync(outDir, { recursive: true });

  for (const shot of shots) {
    // A fresh page for every shot, so each starts from the demo show with nothing selected.
    const page = await cdp.newPage();
    try {
      await page.setup(VIEWPORT, COLOR_SCHEME);
      await page.goto(appUrl);
      await page.waitFor(`document.querySelector('.app-head') && document.fonts.status === 'loaded'`);
      await page.clearStorage();
      if (shot.viewport) await page.setup({ ...VIEWPORT, ...shot.viewport }, COLOR_SCHEME);
      await shot.run(page);
      await page.settle();
      const png = await page.screenshot(shot.clip);
      writeFileSync(join(outDir, `${shot.name}.png`), png);
      console.log(`  ${shot.name}.png`);
    } catch (e) {
      failed = true;
      console.error(`  ${shot.name}: ${e instanceof Error ? e.message : e}`);
    } finally {
      await page.close();
    }
  }
  cdp.close();
} finally {
  chrome.kill();
  await server.close();
  await new Promise((r) => setTimeout(r, 300));
  rmSync(profile, { recursive: true, force: true });
}
if (failed) process.exit(1);

// --- DevTools protocol -------------------------------------------------------------------

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('Could not connect to the browser'));
  });
  let nextId = 1;
  const pending = new Map();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
    else p.resolve(msg.result);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject, method });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  return {
    close: () => ws.close(),
    async newPage() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      return makePage((method, params) => send(method, params, sessionId), () => send('Target.closeTarget', { targetId }));
    },
  };
}

function makePage(send, close) {
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (expression, timeout = 15000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await evaluate(`!!(${expression})`)) return;
      await sleep(100);
    }
    throw new Error(`Timed out waiting for ${expression}`);
  };
  // Finds an element by CSS selector, or by its visible text among buttons, labels, tabs and the like.
  const find = (target, within = 'document') =>
    `(() => {
      const scope = ${within === 'document' ? 'document' : `document.querySelector(${JSON.stringify(within)})`};
      if (!scope) return null;
      const t = ${JSON.stringify(target)};
      if (t.startsWith('css:')) return scope.querySelector(t.slice(4));
      const want = t.trim().toLowerCase();
      const els = [...scope.querySelectorAll('button, a, label, summary, [role=tab], [role=button], th, td, li, option')];
      const visible = (el) => el.getClientRects().length > 0;
      return els.find((el) => visible(el) && el.textContent.trim().toLowerCase() === want)
        ?? els.find((el) => visible(el) && el.textContent.trim().toLowerCase().startsWith(want))
        ?? null;
    })()`;

  const page = {
    evaluate,
    waitFor,
    sleep,
    close,
    async setup({ width, height, deviceScaleFactor }, scheme) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    },
    async goto(url) {
      await send('Page.enable');
      await send('Page.navigate', { url });
      await waitFor(`document.readyState === 'complete'`);
    },
    // Starts from the demo show even if a previous run left a project in storage.
    async clearStorage() {
      const had = await evaluate(`localStorage.length > 0`);
      if (!had) return;
      await evaluate(`localStorage.clear(), indexedDB.databases().then((dbs) => Promise.all(dbs.map((d) => new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; }))))`);
      await evaluate(`location.reload()`);
      await waitFor(`document.readyState === 'complete' && document.querySelector('.app-head')`);
    },
    async click(target, within) {
      await waitFor(find(target, within), 10000).catch(() => {
        throw new Error(`Nothing to click for "${target}"`);
      });
      await evaluate(`(() => { const el = ${find(target, within)}; el.scrollIntoView({ block: 'center' }); el.click(); })()`);
      await sleep(150);
    },
    // Selects an option in a <select> found by its label text or a CSS selector.
    async select(selector, value) {
      await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) throw new Error('No select ' + ${JSON.stringify(selector)});
        const opt = [...el.options].find((o) => o.value === ${JSON.stringify(value)} || o.textContent.trim() === ${JSON.stringify(value)});
        if (!opt) throw new Error('No option ' + ${JSON.stringify(value)});
        const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        set.call(el, opt.value);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await sleep(150);
    },
    async scrollTo(selector, block = 'start') {
      await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: ${JSON.stringify(block)} })`);
      await sleep(150);
    },
    // Lets images, canvases and WebGL catch up before the picture is taken.
    async settle(ms = 600) {
      await evaluate(`Promise.all([...document.images].map((i) => i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))`);
      await evaluate(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);
      await sleep(ms);
    },
    // clip: what to capture instead of the whole viewport: a CSS selector, `legend:<text>` for the
    // fieldset with that legend, `js:<expression>` for the element it returns, or { target, padding }.
    async screenshot(clip) {
      const params = { format: 'png', captureBeyondViewport: false };
      if (clip) {
        const { target, padding = 0 } = typeof clip === 'string' ? { target: clip } : clip;
        const el = target.startsWith('js:')
          ? target.slice(3)
          : target.startsWith('legend:')
          ? `[...document.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.trim() === ${JSON.stringify(target.slice(7))})`
          : `document.querySelector(${JSON.stringify(target)})`;
        const r = await evaluate(`(async () => {
          const el = ${el};
          if (!el) return null;
          const fits = el.getBoundingClientRect().height < innerHeight - ${padding * 2};
          el.scrollIntoView({ block: fits ? 'center' : 'start' });
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const b = el.getBoundingClientRect();
          return { x: b.left, y: b.top, width: b.width, height: b.height };
        })()`);
        if (!r) throw new Error(`Nothing to capture for ${target}`);
        await sleep(300);
        const vw = await evaluate('innerWidth');
        const vh = await evaluate('innerHeight');
        const x = Math.max(0, r.x - padding);
        const y = Math.max(0, r.y - padding);
        params.clip = { x, y, width: Math.min(vw, r.x + r.width + padding) - x, height: Math.min(vh, r.y + r.height + padding) - y, scale: 1 };
      }
      const { data } = await send('Page.captureScreenshot', params);
      return Buffer.from(data, 'base64');
    },
  };
  return page;
}
