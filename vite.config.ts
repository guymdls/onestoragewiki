import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { APP_NAME, APP_TAGLINE, THEME_STORAGE_KEY } from './src/config/app';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Inject app identity from src/config/app.ts into index.html placeholders. */
function appIdentityHtml(): Plugin {
  return {
    name: 'atlas-app-identity-html',
    transformIndexHtml(html) {
      return html
        .replace(/__APP_NAME__/g, escapeHtml(APP_NAME))
        .replace(/__APP_TAGLINE__/g, escapeHtml(APP_TAGLINE))
        .replace(/__THEME_STORAGE_KEY__/g, JSON.stringify(THEME_STORAGE_KEY));
    },
  };
}

function chunkFor(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/');
  // Shared CJS interop helpers must live in an eagerly-loaded chunk, otherwise
  // they can drag a lazy chunk into the initial modulepreload list.
  // (react is CJS, always eager, and has no deps of its own, so it is the safe home.)
  if (normalized.includes('commonjsHelpers')) return 'vendor-react';
  // ELK's main-thread fallback stays a natural lazy chunk (only fetched if the worker fails).
  if (normalized.includes('/node_modules/elkjs/lib/elk-worker')) return undefined;
  if (normalized.includes('/node_modules/')) {
    if (/\/node_modules\/(react|react-dom|scheduler)\//.test(normalized)) return 'vendor-react';
    if (/\/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(normalized)) {
      return 'vendor-motion';
    }
    if (normalized.includes('/node_modules/lucide-react/')) return 'vendor-icons';
    if (normalized.includes('/node_modules/elkjs/')) return 'vendor-elk-api';
    return 'vendor';
  }
  if (normalized.includes('/src/registry/') || normalized.includes('/src/schema/')) {
    return 'registry';
  }
  return undefined;
}

export default defineConfig(({ mode }) => ({
  // Relative base so the build works from any sub-path (e.g. GitHub Pages project sites).
  base: './',
  plugins: [react(), appIdentityHtml()],
  resolve: {
    alias:
      mode === 'test'
        ? []
        : [
            {
              // Run ELK in a Web Worker: layout code keeps importing the bundled
              // entry, but the app gets a worker-backed drop-in replacement.
              find: /^elkjs\/lib\/elk\.bundled\.js$/,
              replacement: '/src/lib/elkWorkerClient.ts',
            },
          ],
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    // The ELK engine (~1.6 MB) ships as a separate worker asset / lazy fallback chunk.
    chunkSizeWarningLimit: 1700,
    rollupOptions: {
      output: {
        manualChunks: chunkFor,
      },
    },
  },
}));
