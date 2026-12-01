import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

function getLastUpdatedIso(): string {
  try {
    const out = execSync('git log -1 --format=%cI', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    if (out) return out;
  } catch {
    // fallback to build timestamp
  }
  return new Date().toISOString();
}

export default defineConfig({
  base: './',
  define: {
    __LAST_UPDATED__: JSON.stringify(getLastUpdatedIso()),
  },
  server: {
    port: 5173,
    open: false,
  },
  plugins: [
    {
      name: 'hall-of-fame-api',
      async configureServer(server) {
        const { attachScoresApi } = await import('./server/scoresDb.mjs');
        attachScoresApi(server.middlewares);
      },
      async configurePreviewServer(server) {
        const { attachScoresApi } = await import('./server/scoresDb.mjs');
        attachScoresApi(server.middlewares);
      },
    },
  ],
});
