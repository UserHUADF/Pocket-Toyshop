import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const isSingle = process.env.SINGLEFILE === '1';

export default defineConfig({
  base: './',
  resolve: { alias: { phaser: 'phaser/dist/phaser.esm.js' } },
  plugins: [{
    name: 'engine-license',
    transformIndexHtml: html => html.replace('</head>', '<!--' + readFileSync('scripts/engine-license.txt', 'utf8') + '-->\n</head>'),
  }],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: isSingle ? 10 * 1024 * 1024 : 8192,
    cssCodeSplit: !isSingle,
    rollupOptions: isSingle
      ? {
          output: {
            format: 'iife',
            inlineDynamicImports: true,
          },
        }
      : undefined,
  },
});
