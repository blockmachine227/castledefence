import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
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
