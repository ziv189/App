import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // works from any folder, so the same build runs on any free host
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
  },
});
