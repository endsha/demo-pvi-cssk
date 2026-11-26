import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Colocated `*.test.ts` / `*.test.tsx` next to the code under test.
    include: ['src/**/*.test.{ts,tsx}'],
    // Skip cross-cutting concerns that need a real browser (Turnstile,
    // localStorage timing, animations). Playwright will cover E2E later.
    exclude: ['node_modules', 'dist', 'e2e/**'],
  },
});
