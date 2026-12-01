import { defineConfig } from 'vite';
import { attachScoresApi } from './server/scoresDb.mjs';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    open: false,
  },
  plugins: [
    {
      name: 'hall-of-fame-api',
      configureServer(server) {
        attachScoresApi(server.middlewares);
      },
      configurePreviewServer(server) {
        attachScoresApi(server.middlewares);
      },
    },
  ],
});
