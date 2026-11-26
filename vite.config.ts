import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };
import { thirdPartyNotices } from './build/thirdPartyNotices.mjs';

// Relative base so the built folder works from any static host or sub-path.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    thirdPartyNotices({ heading: 'ScreensPro app: open-source packages included in this build, with their licenses.' }),
  ],
  // The demo set model (demo/demo-stage.glb) is imported as a file.
  assetsInclude: ['**/*.glb'],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { port: 5173 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
