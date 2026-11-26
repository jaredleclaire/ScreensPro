import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { thirdPartyNotices } from './build/thirdPartyNotices.mjs';

// Relative base so the built folder works from any static host or sub-path.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    thirdPartyNotices({ heading: 'ScreensPro app: open-source packages included in this build, with their licenses.' }),
  ],
  server: { port: 5173 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
