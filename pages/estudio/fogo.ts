// Som de fogueira tranquila feito na hora (sem arquivo de áudio): um sopro grave e suave de chama
// e estalos de brasa em intervalos irregulares, uns fraquinhos e de vez em quando um mais forte.
export type Fogo = { ligar: () => Promise<void>; desligar: () => void; fechar: () => void; tocando: () => boolean };

export const criarFogo = (volume = 0.5): Fogo | null => {
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  const ctx: AudioContext = new Ctx();
  const mestre = ctx.createGain();
  mestre.gain.value = 0;
  mestre.connect(ctx.destination);

  const amostras = ctx.sampleRate;
  // ruído branco (estalos) e ruído marrom (sopro grave da chama)
  const branco = ctx.createBuffer(1, amostras * 2, ctx.sampleRate);
  const marrom = ctx.createBuffer(1, amostras * 4, ctx.sampleRate);
  const b = branco.getChannelData(0), m = marrom.getChannelData(0);
  let ultimo = 0;
  for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
  for (let i = 0; i < m.length; i++) { ultimo = (ultimo + 0.02 * (Math.random() * 2 - 1)) / 1.02; m[i] = ultimo * 3.5; }

  // sopro da chama: grave, sempre ligado, com a força variando bem devagar
  const sopro = ctx.createBufferSource(); sopro.buffer = marrom; sopro.loop = true;
  const passaBaixa = ctx.createBiquadFilter(); passaBaixa.type = 'lowpass'; passaBaixa.frequency.value = 420;
  const ganhoSopro = ctx.createGain(); ganhoSopro.gain.value = 0.28;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
  const lfoGanho = ctx.createGain(); lfoGanho.gain.value = 0.09;
  lfo.connect(lfoGanho).connect(ganhoSopro.gain);
  sopro.connect(passaBaixa).connect(ganhoSopro).connect(mestre);
  sopro.start(); lfo.start();

  const estalo = (forte: boolean) => {
    const t = ctx.currentTime + 0.01;
    const fonte = ctx.createBufferSource(); fonte.buffer = branco;
    const filtro = ctx.createBiquadFilter(); filtro.type = 'bandpass';
    filtro.frequency.value = forte ? 700 + Math.random() * 1400 : 1800 + Math.random() * 4200;
    filtro.Q.value = 0.8 + Math.random() * 3;
    const g = ctx.createGain();
    const pico = forte ? 0.8 + Math.random() * 0.5 : 0.12 + Math.random() * 0.34;
    const dur = forte ? 0.03 + Math.random() * 0.05 : 0.006 + Math.random() * 0.02;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pico, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    fonte.connect(filtro).connect(g).connect(mestre);
    fonte.start(t, Math.random() * 1.5, dur + 0.02);
  };
  let relogio = 0;
  const agenda = () => {
    const rajada = Math.random() < 0.34 ? 2 + Math.floor(Math.random() * 3) : 1;   // às vezes vários estalinhos seguidos
    for (let i = 0; i < rajada; i++) window.setTimeout(() => estalo(Math.random() < 0.16), i * (25 + Math.random() * 70));
    relogio = window.setTimeout(agenda, 120 + Math.random() * 1100);
  };

  let ligado = false;
  const aoEsconder = () => { if (document.hidden) void ctx.suspend(); else if (ligado) void ctx.resume(); };
  document.addEventListener('visibilitychange', aoEsconder);
  return {
    ligar: async () => {
      await ctx.resume();
      ligado = true;
      mestre.gain.cancelScheduledValues(ctx.currentTime);
      mestre.gain.setTargetAtTime(volume, ctx.currentTime, 0.9);   // entra devagar
      if (!relogio) agenda();
    },
    desligar: () => {
      ligado = false;
      mestre.gain.cancelScheduledValues(ctx.currentTime);
      mestre.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      window.clearTimeout(relogio); relogio = 0;
    },
    fechar: () => { document.removeEventListener('visibilitychange', aoEsconder); window.clearTimeout(relogio); relogio = 0; void ctx.close(); },
    tocando: () => ligado && ctx.state === 'running',
  };
};
