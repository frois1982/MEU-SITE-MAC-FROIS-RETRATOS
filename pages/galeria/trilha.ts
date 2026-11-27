// Trilha da galeria: "Grand Epic Cinematic Trailer" (Adobe Stock 413924498), versão leve em /public/audio.
// Mapa da faixa (medido): 0–20s abertura suave · 20–50s cresce · 50–125s estável · 130–148s respiro · 150s+ clímax.
// O navegador só libera som depois de um toque: por isso a trilha começa quando a pessoa entra.

const ARQUIVO = '/audio/trilha-grand-epic.m4a';
const ARQUIVO_MP3 = '/audio/trilha-grand-epic.mp3';
const VOLUME = 0.55;
const FIM_DO_LOOP = 127;   // antes do respiro: volta para a parte estável
const INICIO_DO_LOOP = 50;
const CLIMAX = 149;

let audio: HTMLAudioElement | null = null;
let fadeRaf = 0;
let emLoop = true;
let ligado = false;
const ouvintes = new Set<(l: boolean) => void>();

const criar = () => {
  if (audio) return audio;
  const a = new Audio();
  a.src = a.canPlayType('audio/mp4') ? ARQUIVO : ARQUIVO_MP3;
  a.preload = 'auto';
  a.volume = 0;
  a.addEventListener('timeupdate', () => {
    if (emLoop && a.currentTime >= FIM_DO_LOOP) a.currentTime = INICIO_DO_LOOP;
  });
  a.addEventListener('ended', () => { a.currentTime = INICIO_DO_LOOP; a.play().catch(() => {}); });
  audio = a;
  return a;
};

const fade = (alvo: number, ms: number, depois?: () => void) => {
  const a = audio;
  if (!a) return;
  cancelAnimationFrame(fadeRaf);
  const inicio = a.volume;
  const t0 = performance.now();
  const passo = (t: number) => {
    const p = Math.min(1, (t - t0) / ms);
    a.volume = Math.max(0, Math.min(1, inicio + (alvo - inicio) * p));
    if (p < 1) fadeRaf = requestAnimationFrame(passo);
    else depois?.();
  };
  fadeRaf = requestAnimationFrame(passo);
};

const avisar = () => ouvintes.forEach((f) => f(ligado));

export const trilha = {
  ligada: () => ligado,
  ouvir(f: (l: boolean) => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
  /** Primeira entrada: toca desde o começo com entrada suave. */
  async iniciar() {
    const a = criar();
    a.currentTime = 0;
    emLoop = true;
    try { await a.play(); ligado = true; fade(VOLUME, 2500); } catch { ligado = false; }
    avisar();
  },
  async alternar() {
    const a = criar();
    if (ligado) { ligado = false; fade(0, 600, () => a.pause()); }
    else {
      try { await a.play(); ligado = true; fade(VOLUME, 1200); } catch { ligado = false; }
    }
    avisar();
  },
  /** Momento da confirmação do pedido: vai para o clímax. */
  climax() {
    const a = audio;
    if (!a || !ligado) return;
    emLoop = false;
    fade(0.05, 700, () => { a.currentTime = CLIMAX; fade(VOLUME + 0.1, 1800); });
  },
  parar() {
    if (!audio) return;
    ligado = false;
    const a = audio;
    fade(0, 500, () => a.pause());
    avisar();
  },
};
