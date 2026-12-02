// Palco da vitrine de produtos: Ambiente 1 (fundo liso, tudo em 3D) e Ambiente 2 (peças na parede de um ambiente).
// É desenhado direto no DOM (3D em CSS), num espaço fixo de 1920 × 1560 que é reduzido para caber na tela.

export type Produto = 'quadro' | 'trio' | 'seis' | 'album';
export type Cena = 'sala' | 'aparador' | 'folhagem';

export type EstadoPalco = {
  ambiente: 1 | 2;
  cena: Cena;
  produto: Produto;
  /** Medidas do quadro em cm (já na orientação escolhida) e se é o tamanho pequeno. */
  largura: number; altura: number; pequeno: boolean;
  moldura: string;
  parede: string;
  /** Endereços das fotos: o quadro usa a primeira; os mini-quadros, uma por posição. */
  fotos: string[];
  slot: number;
  capa: { nome: string; comFoto: boolean; foto: string };
  /** Fotos de cada lâmina do álbum, na ordem dos espaços de LAMINAS. */
  album: string[][];
};

// Posições em % da folha aberta (2:1). 'v' = espaço vertical, 'h' = horizontal.
export const LAMINAS: ['v' | 'h', number, number, number, number][][] = [
  [['h', 0, 0, 100, 100]],
  [['v', 7.5, 4, 35, 92], ['v', 57.5, 4, 35, 92]],
  [['v', 0, 0, 50, 100], ['v', 52.5, 13, 23, 74], ['h', 76.5, 31, 21, 38]],
  [['h', 2.5, 17, 46, 66], ['h', 51.5, 17, 46, 66]],
  [['h', 0, 0, 100, 100]],
  [['v', 2, 18, 19, 64], ['h', 22.5, 6, 55, 88], ['v', 79, 18, 19, 64]],
];

// ppc = pixels da cena por centímetro; (cx, cy) = centro das peças na parede; mesa = altura do tampo.
const CENAS = {
  sala: { ppc: 6.3, cx: 1010, cy: 510, mesa: 0, zoom: 1.4, visaoY: 760 },
  aparador: { ppc: 5.24, cx: 955, cy: 770, mesa: 1137, zoom: 1.55, visaoY: 890 },
  folhagem: { ppc: 5.24, cx: 955, cy: 770, mesa: 1137, zoom: 1.55, visaoY: 890 },
};

const N = LAMINAS.length + 1; // folhas do álbum (a primeira é a capa)
const L = 820; // lado do álbum no palco

const el = (cls: string, css = '', tag = 'div') => {
  const d = document.createElement(tag);
  d.className = cls;
  d.style.cssText = css;
  return d;
};
const botao = (cls: string, css: string, rotulo: string) => {
  const b = el(cls, css, 'button') as HTMLButtonElement;
  b.type = 'button';
  b.setAttribute('aria-label', rotulo);
  return b;
};
const url = (u: string) => `url("${u.replace(/"/g, '%22')}")`;
const fundoFoto = (u: string) => `background-image:${url(u)};background-size:cover;background-position:center 25%`;
const brilho = (c: string) => `linear-gradient(135deg,#ffffff40,transparent 35%,#00000050),${c}`;

/* ——— Couro desenhado ponto a ponto: grão em relevo e o nome afundado, como gravação a ferro quente ——— */
const cacheCouro = new Map<string, string>();
const couro = (nome: string | null, comFoto: boolean, w = 820, h = 820) => {
  const chave = `${nome}|${comFoto}|${w}`;
  const pronto = cacheCouro.get(chave);
  if (pronto) return pronto;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const x = cv.getContext('2d', { willReadFrequently: true })!;
  x.filter = 'blur(1.3px)'; x.fillStyle = x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (nome !== null) {
    x.lineWidth = 3; x.strokeRect(46, 46, w - 92, h - 92);
    let t = comFoto ? 58 : 88;
    const txt = nome.toUpperCase();
    (x as any).letterSpacing = '7px';
    do { x.font = `${t}px Georgia, "Times New Roman", serif`; t -= 2; } while (x.measureText(txt).width > w - 190 && t > 20);
    x.fillText(txt, w / 2, comFoto ? 690 : h / 2);
    if (!comFoto) x.fillRect(w / 2 - 60, h / 2 + 72, 120, 3);
    else { x.lineWidth = 5; x.strokeRect(190, 120, 440, 480); }
  }
  const marca = x.getImageData(0, 0, w, h).data;
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const C = 11, gx = Math.ceil(w / C) + 2, gy = Math.ceil(h / C) + 2;
  const pts: [number, number][] = Array.from({ length: gx * gy }, () => [r(), r()]);
  const alt = new Float32Array(w * h), m = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let X = 0; X < w; X++) {
      const wx = X + Math.sin(y * 0.11) * 2.2, wy = y + Math.sin(X * 0.09) * 2.2;
      const cx = Math.max(0, Math.floor(wx / C)), cy = Math.max(0, Math.floor(wy / C));
      let d1 = 9, d2 = 9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const p = pts[((cy + j + gy) % gy) * gx + ((cx + i + gx) % gx)];
          const d = Math.hypot(cx + i + p[0] - wx / C, cy + j + p[1] - wy / C);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
      }
      const k = y * w + X, mk = marca[k * 4 + 3] / 255;
      m[k] = mk;
      alt[k] = (Math.min(1, (d2 - d1) * 2.4) * 1.5 + r() * 0.45) * (1 - 0.85 * mk) - mk * 3.4;
    }
  }
  const img = x.createImageData(w, h), o = img.data, base = [104, 62, 37];
  for (let y = 0; y < h; y++) {
    for (let X = 0; X < w; X++) {
      const k = y * w + X;
      const dx = alt[k] - alt[y * w + Math.max(0, X - 1)], dy = alt[k] - alt[Math.max(0, y - 1) * w + X];
      const luz = 1 + (dx + dy) * 0.2 + (r() - 0.5) * 0.07 + 0.16 * (1 - (X + y) / (w + h)) - 0.07;
      const q = 1 - 0.48 * m[k];
      for (let c = 0; c < 3; c++) o[k * 4 + c] = base[c] * luz * q + Math.max(0, dx + dy) * 9;
      o[k * 4 + 3] = 255;
    }
  }
  x.filter = 'none'; x.putImageData(img, 0, 0);
  const dados = cv.toDataURL('image/jpeg', 0.9);
  if (cacheCouro.size > 20) cacheCouro.clear();
  cacheCouro.set(chave, dados);
  return dados;
};

export type Palco = {
  desenhar: (e: EstadoPalco) => void;
  verLateral: () => void;
  deFrente: () => void;
  /** Vira o álbum: +1 próxima, -1 anterior, um número grande negativo fecha. */
  virar: (passo: number) => void;
  destruir: () => void;
};

export const criarPalco = (
  raiz: HTMLElement,
  avisos: { aoEscolherSlot: (i: number) => void; aoVirar: (lamina: number) => void },
): Palco => {
  const zoom = el('vit-zoom'), fundo = el('vit-fundo'), mundo = el('vit-mundo');
  zoom.append(fundo, mundo);
  raiz.replaceChildren(zoom);

  let e: EstadoPalco | null = null;
  let rx = -6, ry = -24, aberto = 0, chaveGiro = '';
  let arrastou = false;
  let inicio: [number, number, number, number] | null = null;

  const escalar = () => { mundo.style.transform = `scale(${raiz.clientWidth / 1920})`; };
  const observador = new ResizeObserver(escalar);
  observador.observe(raiz);

  const apertar = (ev: PointerEvent) => {
    arrastou = false; // sempre zera: senão um arraste antigo faria o próximo toque ser ignorado
    if (e?.ambiente !== 1) return;
    inicio = [ev.clientX, ev.clientY, rx, ry];
  };
  const mover = (ev: PointerEvent) => {
    if (!inicio) return;
    const dx = ev.clientX - inicio[0], dy = ev.clientY - inicio[1];
    if (Math.hypot(dx, dy) > 8) arrastou = true;
    if (!arrastou) return;
    ry = Math.max(-78, Math.min(78, inicio[3] + dx * 0.35));
    rx = Math.max(-45, Math.min(45, inicio[2] - dy * 0.3));
    aplicar();
  };
  const soltar = () => { inicio = null; };
  raiz.addEventListener('pointerdown', apertar);
  window.addEventListener('pointermove', mover);
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);

  const aplicar = () => {
    const g = mundo.querySelector<HTMLElement>('.vit-giro'), s = mundo.querySelector<HTMLElement>('.vit-sombras');
    if (!g || !s) return;
    const t = `rotateX(${rx}deg) rotateY(${ry}deg)`;
    g.style.transform = t;
    s.style.transform = `translate(${70 - ry * 1.6}px,${95 + rx * 1.6}px) ${t}`;
  };

  const marcarSlot = (b: HTMLElement, i: number) => {
    if (e!.produto === 'quadro') return;
    b.onclick = () => { if (!arrastou) avisos.aoEscolherSlot(i); };
  };

  /* ——— Ambiente 2: peças chapadas na parede, ou porta-retrato apoiado no móvel ——— */
  const peca = (x: number, y: number, w: number, h: number, ppc: number, i: number) => {
    const m = w > 25 ? 2.4 : 1.5;
    const b = botao('vit-q', `left:${x}px;top:${y}px;width:${w * ppc}px;height:${h * ppc}px;background:${brilho(e!.moldura)}`, `Quadro ${i + 1}`);
    b.append(el('', `left:${m * ppc}px;top:${m * ppc}px;right:${m * ppc}px;bottom:${m * ppc}px;${fundoFoto(e!.fotos[i % e!.fotos.length])}`, 'i'));
    marcarSlot(b, i);
    return b;
  };
  const portaRetrato = (w: number, h: number, ppc: number, cx: number, base: number) => {
    const W = w * ppc, H = h * ppc, g = el('', 'position:absolute;inset:0');
    g.append(el('vit-contato', `left:${cx - W / 2 + 6}px;top:${base - 12}px;width:${W + W * 0.42}px`));
    g.append(el('vit-apoio', `left:${cx + W / 2 - 30}px;top:${base - H * 0.74}px;width:${W * 0.34 + 30}px;height:${H * 0.74}px;clip-path:polygon(0 0,22% 0,100% 100%,80% 100%,0 14%)`));
    const q = peca(cx - W / 2, base - H, w, h, ppc, 0);
    q.style.transformOrigin = '50% 100%';
    q.style.transform = 'perspective(1400px) rotateY(-14deg) rotateX(3deg)';
    q.style.boxShadow = '5px 0 0 #0b0908,9px 2px 14px #0007';
    g.append(q);
    return g;
  };
  const naParede = () => {
    const E = e!, c = CENAS[E.cena];
    if (E.produto === 'quadro') {
      const W = E.largura * c.ppc, H = E.altura * c.ppc;
      if (c.mesa && E.pequeno) mundo.append(portaRetrato(E.largura, E.altura, c.ppc, c.cx, c.mesa));
      else mundo.append(peca(c.cx - W / 2, c.cy - H / 2, E.largura, E.altura, c.ppc, 0));
      return;
    }
    const linhas = E.produto === 'seis' ? 2 : 1, W = 70, H = linhas * 20 + (linhas - 1) * 5;
    for (let i = 0; i < 3 * linhas; i++) {
      mundo.append(peca(c.cx - (W * c.ppc) / 2 + (i % 3) * 25 * c.ppc, c.cy - (H * c.ppc) / 2 + Math.floor(i / 3) * 25 * c.ppc, 20, 20, c.ppc, i));
    }
  };

  /* ——— Ambiente 1: tudo em 3D ——— */
  type Face = [string, ((f: HTMLElement) => void)?];
  const caixa = (w: number, h: number, d: number, x: number, y: number, faces: Record<string, Face>) => {
    const c = el('vit-caixa', `left:${x}px;top:${y}px;width:${w}px;height:${h}px`);
    const lados: Record<string, [number, number, string]> = {
      frente: [w, h, `translateZ(${d / 2}px)`], tras: [w, h, `rotateY(180deg) translateZ(${d / 2}px)`],
      dir: [d, h, `rotateY(90deg) translateZ(${w - d / 2}px)`], esq: [d, h, `rotateY(-90deg) translateZ(${d / 2}px)`],
      cima: [w, d, `rotateX(90deg) translateZ(${d / 2}px)`], baixo: [w, d, `rotateX(-90deg) translateZ(${h - d / 2}px)`],
    };
    for (const k of Object.keys(lados)) {
      const [fw, fh, t] = lados[k], [css, preparar] = faces[k];
      const f = el('vit-f', `left:0;top:0;width:${fw}px;height:${fh}px;transform:${t};${css}`, preparar ? 'button' : 'div');
      preparar?.(f);
      c.append(f);
    }
    return c;
  };
  const cena3d = () => {
    const cs = el('vit-cena3d'), c = el('vit-cena3d'), s = el('vit-sombras'), g = el('vit-giro');
    cs.append(s); c.append(g); mundo.append(cs, c);
    return [g, s] as const;
  };
  const sombra = (s: HTMLElement, x: number, y: number, w: number, h: number) =>
    s.append(el('vit-sombra', `left:${x}px;top:${y}px;width:${w}px;height:${h}px`));

  const quadros3d = () => {
    const E = e!, [g, s] = cena3d();
    const um = E.produto === 'quadro', cols = um ? 1 : 3, linhas = E.produto === 'seis' ? 2 : 1;
    const w = um ? E.largura : 20, h = um ? E.altura : 20, gap = 5;
    const W = cols * w + (cols - 1) * gap, H = linhas * h + (linhas - 1) * gap;
    const ppc = um ? 11.4 : Math.min(1450 / W, 1050 / H);
    const d = (um ? 4 : 3) * ppc, m = (w > 25 ? 2.4 : 1.5) * ppc, cor = E.moldura;
    const lado = (clara: boolean): Face => [`background:linear-gradient(90deg,#0000,${clara ? '#fff3' : '#0006'}),${cor}`];
    for (let i = 0; i < cols * linhas; i++) {
      const x = (-W * ppc) / 2 + (i % cols) * (w + gap) * ppc, y = (-H * ppc) / 2 + Math.floor(i / cols) * (h + gap) * ppc;
      g.append(caixa(w * ppc, h * ppc, d, x, y, {
        frente: [`background:${brilho(cor)}`, (f) => {
          (f as HTMLButtonElement).type = 'button';
          f.setAttribute('aria-label', `Quadro ${i + 1}`);
          marcarSlot(f, i);
          f.append(el('', `left:${m}px;top:${m}px;right:${m}px;bottom:${m}px;${fundoFoto(E.fotos[i % E.fotos.length])};box-shadow:inset 3px 4px 9px #0008`, 'i'));
        }],
        tras: [`background:#a98d68;box-shadow:inset 0 0 0 ${m}px ${cor}`], dir: lado(false), esq: lado(true), cima: lado(true), baixo: lado(false),
      }));
      sombra(s, x, y, w * ppc, h * ppc);
    }
  };

  // Cada lâmina é uma folha aberta (1640 × 820) dividida entre as duas páginas.
  const lamina = (k: number, lado: 0 | 1) => {
    const p = el('', 'position:absolute;inset:0;background:#fbfaf7;overflow:hidden');
    const f = el('', `position:absolute;top:0;left:${lado ? -L : 0}px;width:${L * 2}px;height:${L}px`);
    LAMINAS[k].forEach((s, i) => f.append(el('', `position:absolute;left:${s[1]}%;top:${s[2]}%;width:${s[3]}%;height:${s[4]}%;${fundoFoto(e!.album[k][i])}`)));
    p.append(f, el('', `position:absolute;top:0;bottom:0;${lado ? 'left' : 'right'}:0;width:70px;background:linear-gradient(${lado ? 90 : 270}deg,#0006,#0000)`));
    return p;
  };
  const posicaoFolha = (n: number) => {
    const virada = n < aberto;
    return `translateZ(${virada ? 4 + n * 3 : 4 + (N - n) * 3}px) rotateY(${virada ? -180 : 0}deg)`;
  };
  const album3d = () => {
    const E = e!, [g, s] = cena3d();
    g.classList.add('vit-livro');
    const liso = `background:url(${couro(null, false, 410, 410)})`;
    const capa = `background:url(${couro(E.capa.nome, E.capa.comFoto)}) center/cover`;
    const lombada = `background:linear-gradient(90deg,#0007,#fff2 45%,#0006),url(${couro(null, false, 410, 410)})`;
    const papel = 'background:repeating-linear-gradient(90deg,#f1ede4 0 2px,#cfc8ba 2px 3px)';
    const papelH = 'background:repeating-linear-gradient(0deg,#f1ede4 0 2px,#cfc8ba 2px 3px)';
    const contra = caixa(L, L, 18, 0, -L / 2, { frente: ['background:#f4f1eb'], tras: [liso], dir: [liso], esq: [liso], cima: [liso], baixo: [liso] });
    contra.style.transform = 'translateZ(-45px)';
    const miolo = caixa(L - 22, L - 22, 34, 0, -L / 2 + 11, { frente: ['background:#f4f1eb'], tras: ['background:#f4f1eb'], dir: [papel], esq: [liso], cima: [papelH], baixo: [papelH] });
    miolo.style.transform = 'translateZ(-18px)';
    g.append(contra, miolo, el('vit-lombada', `left:-14px;top:${-L / 2}px;height:${L}px;${lombada}`));
    for (let n = 0; n < N; n++) {
      const f = el('vit-folha', `width:${L}px;height:${L}px;top:${-L / 2}px;transform:${posicaoFolha(n)}`);
      const frente = el('vit-pg'), verso = el('vit-pg vit-verso');
      if (n === 0) {
        frente.style.cssText = capa;
        if (E.capa.comFoto) frente.append(el('', `position:absolute;left:195px;top:125px;width:430px;height:470px;${fundoFoto(E.capa.foto)};box-shadow:inset 4px 5px 10px #000a`));
      } else frente.append(lamina(n - 1, 1));
      if (n < LAMINAS.length) verso.append(lamina(n, 0));
      f.append(frente, verso);
      g.append(f);
    }
    sombra(s, 0, -L / 2, L, L);
    ajustarAlbum();
  };
  // Atualiza o álbum sem recriar as folhas, para a página virar com movimento.
  const ajustarAlbum = () => {
    const g = mundo.querySelector<HTMLElement>('.vit-giro'), s = mundo.querySelector<HTMLElement>('.vit-sombras');
    if (!g || !s) return;
    g.querySelectorAll<HTMLElement>('.vit-folha').forEach((f, n) => {
      f.style.transform = posicaoFolha(n);
      f.onclick = n >= aberto - 1 && n <= aberto ? () => { if (!arrastou) virar(n < aberto ? -1 : 1); } : null;
    });
    g.style.left = s.style.left = `${aberto ? 960 : 960 - L / 2}px`;
    g.querySelector<HTMLElement>('.vit-lombada')!.style.display = aberto ? 'none' : 'block';
    const b = s.firstChild as HTMLElement;
    b.style.left = `${aberto ? -L : 0}px`;
    b.style.width = `${aberto ? L * 2 : L}px`;
    aplicar();
  };

  const virar = (passo: number) => {
    const antes = aberto;
    aberto = Math.max(0, Math.min(N - 1, aberto + passo));
    if (aberto === antes) return;
    if (aberto === 0) { rx = -6; ry = -24; } else if (antes === 0) { rx = 14; ry = 0; }
    ajustarAlbum();
    avisos.aoVirar(aberto);
  };

  const desenhar = (novo: EstadoPalco) => {
    e = novo;
    const chave = `${novo.ambiente}|${novo.produto}`;
    if (chave !== chaveGiro) {
      chaveGiro = chave; rx = -6; ry = -24;
      if (aberto) { aberto = 0; avisos.aoVirar(0); }
    }
    const sala = novo.ambiente === 2, c = CENAS[novo.cena];
    raiz.classList.toggle('vit-tresd', !sala);
    fundo.style.backgroundImage = sala
      ? `url("/ambientes/${novo.cena}.jpg")`
      : `radial-gradient(120% 90% at 30% 15%,color-mix(in srgb,${novo.parede},#fff 22%),${novo.parede},color-mix(in srgb,${novo.parede},#000 22%))`;
    // Nos mini-quadros a cena se aproxima, como quem chega mais perto da parede.
    const perto = sala && (novo.produto === 'trio' || novo.produto === 'seis');
    const z = perto ? c.zoom : 1;
    const x0 = Math.max(0, Math.min(1920 - 1920 / z, c.cx - 960 / z)), y0 = Math.max(0, Math.min(1560 - 1560 / z, c.visaoY - 780 / z));
    zoom.style.transform = perto ? `scale(${z}) translate(${-x0 / 19.2}%,${-y0 / 15.6}%)` : 'none';
    mundo.replaceChildren();
    if (sala) naParede();
    else if (novo.produto === 'album') album3d();
    else { quadros3d(); aplicar(); }
    escalar();
  };

  return {
    desenhar,
    verLateral: () => { rx = -4; ry = ry < 0 ? 62 : -62; aplicar(); },
    deFrente: () => { rx = 0; ry = 0; aplicar(); },
    virar,
    destruir: () => {
      observador.disconnect();
      raiz.removeEventListener('pointerdown', apertar);
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      raiz.replaceChildren();
    },
  };
};
