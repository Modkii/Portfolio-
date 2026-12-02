import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const page = (name: string): string => fileURLToPath(new URL(`./${name}`, import.meta.url));

export default defineConfig({
  server: { port: 5173, strictPort: false },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: page('index.html'),
        lab: page('lab.html'),
      },
    },
  },
});
