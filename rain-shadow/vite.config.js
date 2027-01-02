import { readdirSync, statSync } from 'node:fs';
import { defineConfig } from 'vite';

const made = new URL('./public/real/', import.meta.url);

export default defineConfig({
  base: './', // works from any folder, so the same build runs on any free host
  define: {
    // What was made in Blender, and how many bytes each file has: so the page can ask for everything at once and show how
    // much of it has come (src/view/real/files.js).
    __REAL_FILES__: JSON.stringify(Object.fromEntries(readdirSync(made).filter((f) => /\.(json|webp)$/.test(f)).map((f) => [f, statSync(new URL(f, made)).size]))),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
  },
});
