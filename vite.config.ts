import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const page = (name: string): string => fileURLToPath(new URL(`./${name}`, import.meta.url));

export default defineConfig(({ command }) => ({
  server: { port: 5173, strictPort: false },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: page('index.html'),
        dive: page('deep-dive.html'),
        // O /lab é página de teste: existe no dev server, fica fora do build.
        ...(command === 'serve' ? { lab: page('lab.html') } : {}),
      },
    },
  },
}));
