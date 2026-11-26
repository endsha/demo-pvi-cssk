import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { visualizer } from 'rollup-plugin-visualizer'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Emits dist/stats.html after `yarn build` — inspect chunk sizes, treemap,
    // gzip/brotli view. Not served to users; open manually.
    visualizer({
      filename: 'dist/stats.html',
      template: 'treemap',
      gzipSize: true,
      brotliSize: true,
    }),
  ],
  build: {
    // Warn (build still succeeds) if any chunk > 600KB. Bump only after
    // splitting is exhausted.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Split large vendors into stable, cacheable chunks so releases that
        // only touch app code don't bust the vendor cache.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react-router')) return 'react-vendor';
          if (
            id.includes('/react-dom/') ||
            id.includes('/react/') ||
            id.includes('scheduler')
          )
            return 'react-vendor';
          if (id.includes('/antd/') || id.includes('@ant-design')) return 'antd-vendor';
          if (id.includes('@tanstack')) return 'query-vendor';
          if (id.includes('i18next') || id.includes('react-i18next')) return 'i18n-vendor';
          return undefined;
        },
      },
    },
  },
  server: {
    // Dev-only convenience: lets code call relative `/api/...` paths and
    // avoid a cross-origin round trip to the local backend without needing
    // a real Origin/CORS setup for localhost. Not used today — the
    // features/* services currently call `VITE_API_BASE_URL` as an
    // absolute URL directly (proxied through pvi-admin-api's LandingProxy,
    // which already sets CORS + Origin-allowlist headers for that) — but
    // available for anything that's proxy-friendlier as a relative call.
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
