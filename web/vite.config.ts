import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    minify: 'esbuild',
    cssMinify: true,
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('wasm-pkg')) {
            return 'wasm-engine';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
  },
  optimizeDeps: {
    exclude: ['./src/wasm-pkg/latent_engine.js'],
  },
});
