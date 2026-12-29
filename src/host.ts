/**
 * A sala aberta de dentro do site. O botão a mostra numa moldura de tela cheia, e não
 * trocando de página: no celular o navegador só deixa tocar som na página em que houve
 * um toque, e assim o toque no botão já vale para a música da sala. Quem abre o
 * endereço da sala direto não tem moldura (host é null), e o som espera um toque.
 */
export interface Host {
  /** Som já liberado pelo toque no botão */
  audio: AudioContext;
  /** A música, que começa a baixar no toque; null se não der */
  music: Promise<AudioBuffer | null>;
  /** Giro do anel agora */
  angle(): number;
  /** A sala já tem o que mostrar */
  arrived(): void;
}

declare global {
  interface Window {
    sala?: Host;
  }
}

function find(): Host | null {
  try {
    return window.parent === window ? null : (window.parent.sala ?? null);
  } catch {
    // Dentro da página de outra pessoa: é como abrir direto.
    return null;
  }
}

export const host = find();

/**
 * Música da sala (gravação de terceiros, ver o README). Sem o arquivo, ou sem rede, a
 * sala toca só o ruído.
 */
export async function loadMusic(ctx: AudioContext): Promise<AudioBuffer | null> {
  try {
    return await ctx.decodeAudioData(await (await fetch('/dive/trilha.aac')).arrayBuffer());
  } catch {
    return null;
  }
}
