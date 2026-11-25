import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Relative base so the built folder works from any static host or sub-path.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
