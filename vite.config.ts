import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const page = (name: string): string => fileURLToPath(new URL(`./${name}`, import.meta.url));

/**
 * Troca de página sem tela vazia entre o site e a sala: o navegador segura a
 * imagem da página de antes até o script desta rodar e desenhar o primeiro
 * quadro. A sala também anuncia o pedaço pesado (start.ts, com o Three.js), para
 * o site poder baixá-lo enquanto os pontos se juntam (warm, em crossing.ts).
 */
const crossing: Plugin = {
  name: 'crossing',
  transformIndexHtml: {
    order: 'post',
    handler(html, { path, bundle }) {
      const held = html.replace(/<script type="module"(?=[^>]*\ssrc="\/(?:assets|src)\/)/g, '<script type="module" blocking="render"');
      const start = Object.values(bundle ?? {}).find((c) => c.type === 'chunk' && c.isDynamicEntry && c.facadeModuleId?.endsWith('/dive/start.ts'));
      if (!start || !path.endsWith('deep-dive.html')) return held;
      return { html: held, tags: [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${start.fileName}` }, injectTo: 'head' }] };
    },
  },
};

export default defineConfig(({ command }) => ({
  plugins: [crossing],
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
