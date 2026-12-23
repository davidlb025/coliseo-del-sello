import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'aviso-de-arranque',
    transformIndexHtml: () => [{
      tag: 'script', injectTo: 'head-prepend', children: readFileSync(new URL('./src/red/arranque.js', import.meta.url), 'utf-8'),
    }],
  }],
  // En desarrollo, `/ws` va al servidor de juego (npm run servidor).
  server: { proxy: { '/ws': { target: 'ws://127.0.0.1:8787', ws: true } } },
  test: { include: ['src/**/*.test.ts', 'servidor/**/*.test.ts'], environment: 'node' },
});
