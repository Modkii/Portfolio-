const LOOK: WebGLContextAttributes = {
  // Canvas opaco: o alfa da sala é só um recado para o acabamento.
  alpha: false,
  antialias: false,
  powerPreference: 'high-performance',
};

/** Abre o canvas em WebGL 2; null se o navegador não der conta. Repetir devolve o mesmo. */
export const openGl = (canvas: HTMLCanvasElement): WebGL2RenderingContext | null => canvas.getContext('webgl2', LOOK) as WebGL2RenderingContext | null;
