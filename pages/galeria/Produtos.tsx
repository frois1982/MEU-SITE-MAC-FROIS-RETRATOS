import React, { useEffect, useRef, useState } from 'react';
import { Check, Plus, Frame, Grid3x3, BookOpen, RotateCcw, Repeat } from 'lucide-react';
import {
  FotoGaleria, brl, QUADRO_TAMANHOS, QUADRO_ACABAMENTOS, MINI_QUADROS, ALBUM,
} from '../../data/galeria-demo';

export type Carrinho = {
  quadro?: { tamanho: string; acabamento: string };
  mini?: string;
  album?: boolean;
};

const reduzido = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ——— Giro por arraste (mouse ou dedo) ———
   Arrastar na horizontal gira em volta do eixo vertical sem limite: dá para ver o verso.
   Enquanto ninguém mexe, a peça balança de leve. */
type Giro = { x: number; y: number };

const useGiro = (inicial: Giro, limiteY = Infinity) => {
  const [giro, setGiroState] = useState<Giro>(inicial);
  const [animando, setAnimando] = useState(false);
  const mexeu = useRef(false);
  const arraste = useRef<{ px: number; py: number; g: Giro; moveu: boolean } | null>(null);
  const ultimoFoiArraste = useRef(false);
  const giroRef = useRef(giro);
  const setGiro = (g: Giro) => { giroRef.current = g; setGiroState(g); };

  useEffect(() => {
    if (reduzido()) return;
    let raf = 0; const t0 = performance.now();
    const loop = (t: number) => {
      if (!mexeu.current) {
        const s = (t - t0) / 1000;
        setGiro({ x: inicial.x + Math.sin(s * 0.6) * 2, y: inicial.y + Math.sin(s * 0.4) * 9 });
        raf = requestAnimationFrame(loop);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const limitarY = (y: number) => Math.max(-limiteY, Math.min(limiteY, y));

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return; // botões da cena continuam clicáveis
      mexeu.current = true; setAnimando(false); ultimoFoiArraste.current = false;
      arraste.current = { px: e.clientX, py: e.clientY, g: giroRef.current, moveu: false };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const a = arraste.current;
      if (!a) return;
      const dx = e.clientX - a.px, dy = e.clientY - a.py;
      if (Math.abs(dx) + Math.abs(dy) > 4) a.moveu = true;
      setGiro({ x: Math.max(-55, Math.min(55, a.g.x - dy * 0.35)), y: limitarY(a.g.y + dx * 0.6) });
    },
    onPointerUp: () => { ultimoFoiArraste.current = !!arraste.current?.moveu; arraste.current = null; },
    onPointerCancel: () => { arraste.current = null; },
  };

  /** O último gesto foi um arraste (e não um clique)? Usado pelo álbum para não folhear ao girar. */
  const foiArraste = () => ultimoFoiArraste.current;

  const irPara = (g: Giro) => { mexeu.current = true; setAnimando(true); setGiro(g); setTimeout(() => setAnimando(false), 1300); };
  const mostrandoVerso = () => { const y = ((giroRef.current.y % 360) + 360) % 360; return y > 90 && y < 270; };

  return { giro, handlers, animando, irPara, mostrandoVerso, foiArraste };
};

const transicaoGiro = (animando: boolean) => (animando ? 'transform 1.2s cubic-bezier(.3,.7,.2,1)' : 'transform .08s linear');

const BotoesGiro: React.FC<{ verso: boolean; onVirar: () => void; onFrente: () => void }> = ({ verso, onVirar, onFrente }) => (
  <div className="absolute top-3 right-3 z-[5] flex gap-2">
    <button onClick={onVirar} className="inline-flex items-center gap-2 px-3 py-2 text-[9px] uppercase tracking-[0.25em] bg-black/50 backdrop-blur border border-white/10 text-zinc-300 hover:text-white">
      <Repeat size={12} /> {verso ? 'Ver a frente' : 'Ver o verso'}
    </button>
    <button onClick={onFrente} aria-label="Voltar à posição inicial" className="w-8 h-8 grid place-items-center bg-black/50 backdrop-blur border border-white/10 text-zinc-300 hover:text-white">
      <RotateCcw size={12} />
    </button>
  </div>
);

/* ——— Quadro em 3D na parede ——— */
const ALTURA_POR_TAMANHO: Record<string, number> = { q30: 42, q50: 54, q70: 66 }; // % da altura da parede (o sofá fica abaixo de 70%)
const PROFUNDIDADE = 16;

// Verso do quadro: fundo kraft, cantoneiras, arame para pendurar e etiqueta de autenticidade.
const VersoQuadro: React.FC<{ tamanho: string }> = ({ tamanho }) => (
  <div className="absolute inset-0 verso-kraft">
    {[['3%', '3%'], ['3%', 'auto'], ['auto', '3%'], ['auto', 'auto']].map(([t, l], i) => (
      <span key={i} className="absolute w-[9%] aspect-square rounded-full bg-[#3a3027] opacity-80"
        style={{ top: t === 'auto' ? undefined : t, bottom: t === 'auto' ? '3%' : undefined, left: l === 'auto' ? undefined : l, right: l === 'auto' ? '3%' : undefined }} />
    ))}
    <svg className="absolute left-[12%] right-[12%] top-[14%] w-[76%]" viewBox="0 0 100 30" aria-hidden="true">
      <circle cx="4" cy="22" r="2.4" fill="#8d8a84" /><circle cx="96" cy="22" r="2.4" fill="#8d8a84" />
      <path d="M4 22 Q50 2 96 22" stroke="#b9b6ae" strokeWidth=".9" fill="none" />
    </svg>
    <div className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 w-[64%] bg-[#f6f2e8] px-[6%] py-[7%] text-center shadow-md">
      <p className="tracking-[0.3em] text-[#7a5f2f] font-semibold" style={{ fontSize: '6cqw' }}>MAC FROIS</p>
      <p className="text-zinc-600 mt-[3%] leading-snug" style={{ fontSize: '4.2cqw' }}>Retrato fine art<br />Papel algodão 308 g<br />{QUADRO_TAMANHOS.find((t) => t.id === tamanho)?.nome}</p>
      <div className="h-px bg-zinc-300 my-[6%]" />
      <p className="text-zinc-500 italic leading-snug" style={{ fontSize: '3.8cqw' }}>Certificado de autenticidade nº 0427</p>
    </div>
  </div>
);

const Quadro3D: React.FC<{ foto: FotoGaleria; tamanho: string; acabamento: string }> = ({ foto, tamanho, acabamento }) => {
  const { giro, handlers, animando, irPara, mostrandoVerso } = useGiro({ x: 4, y: -14 });
  const acab = QUADRO_ACABAMENTOS.find((a) => a.id === acabamento) ?? QUADRO_ACABAMENTOS[0];
  const lado = { background: `linear-gradient(to right, ${acab.borda}, ${acab.cor})` };
  const verso = mostrandoVerso();

  return (
    <div className="parede w-full aspect-[4/3] md:aspect-[16/9] select-none touch-none cursor-grab active:cursor-grabbing" {...handlers}>
      <div className="luz" />
      <BotoesGiro verso={verso} onVirar={() => irPara({ x: 6, y: giro.y + 180 })} onFrente={() => irPara({ x: 4, y: -14 })} />
      <div className="absolute inset-x-0 flex justify-center pointer-events-none" style={{ top: '9%', height: '88%', perspective: 1400 }}>
        <div
          className="quadro-3d"
          style={{
            height: `${ALTURA_POR_TAMANHO[tamanho] ?? 54}%`,
            aspectRatio: '2 / 3',
            transform: `translateZ(${-PROFUNDIDADE / 2}px) rotateX(${giro.x}deg) rotateY(${giro.y}deg)`,
            transition: `height .7s cubic-bezier(.2,.7,.2,1), ${transicaoGiro(animando)}`,
          }}
        >
          {/* laterais: a moldura tem profundidade real */}
          <div className="quadro-lado" style={{ ...lado, width: PROFUNDIDADE, height: '100%', left: '100%', top: 0, transformOrigin: 'left center', transform: 'rotateY(90deg)' }} />
          <div className="quadro-lado" style={{ ...lado, width: PROFUNDIDADE, height: '100%', left: -PROFUNDIDADE, top: 0, transformOrigin: 'right center', transform: 'rotateY(-90deg)' }} />
          <div className="quadro-lado" style={{ background: acab.borda, height: PROFUNDIDADE, width: '100%', top: '100%', left: 0, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
          <div className="quadro-lado" style={{ background: acab.cor, height: PROFUNDIDADE, width: '100%', top: -PROFUNDIDADE, left: 0, transformOrigin: 'bottom center', transform: 'rotateX(90deg)' }} />
          {/* verso */}
          <div className="quadro-face face-oculta" style={{ background: acab.borda, transform: `translateZ(${-PROFUNDIDADE}px) rotateY(180deg)`, boxShadow: 'none' }}>
            <div className="absolute" style={{ inset: '3.5%' }}><VersoQuadro tamanho={tamanho} /></div>
          </div>
          {/* frente */}
          <div className="quadro-face face-oculta" style={{ background: acab.cor, border: `1px solid ${acab.borda}` }}>
            <div className="quadro-passe" style={{ inset: '5.5%' }} />
            <div className="quadro-foto" style={{ inset: '12%', backgroundImage: `url(${foto.grande})` }} role="img" aria-label={foto.alt} />
            <div className="quadro-brilho" />
          </div>
        </div>
      </div>
      {/* Sofá como referência de escala */}
      <svg className="sofa" viewBox="0 0 600 150" aria-hidden="true">
        <rect x="20" y="40" width="560" height="70" rx="16" fill="#2b2622" />
        <rect x="40" y="20" width="250" height="60" rx="14" fill="#36302a" />
        <rect x="310" y="20" width="250" height="60" rx="14" fill="#36302a" />
        <rect x="0" y="50" width="50" height="70" rx="14" fill="#312b26" />
        <rect x="550" y="50" width="50" height="70" rx="14" fill="#312b26" />
        <rect x="60" y="118" width="10" height="26" fill="#1a1714" />
        <rect x="530" y="118" width="10" height="26" fill="#1a1714" />
      </svg>
      <p className="absolute bottom-2 left-0 right-0 text-center text-[9px] tracking-[0.3em] uppercase text-zinc-500 z-[4] pointer-events-none">Clique e arraste para girar</p>
    </div>
  );
};

/* ——— Mini-quadros ——— */
const MiniQuadros: React.FC<{ fotos: FotoGaleria[]; qtd: number }> = ({ fotos, qtd }) => {
  const { giro, handlers, animando, irPara, mostrandoVerso } = useGiro({ x: 3, y: -8 });
  const lista = Array.from({ length: qtd }, (_, i) => fotos[i % fotos.length]);
  return (
    <div className="parede w-full aspect-[4/3] md:aspect-[16/9] select-none touch-none cursor-grab active:cursor-grabbing" {...handlers}>
      <div className="luz" />
      <BotoesGiro verso={mostrandoVerso()} onVirar={() => irPara({ x: 4, y: giro.y + 180 })} onFrente={() => irPara({ x: 3, y: -8 })} />
      <div className="absolute inset-0 flex items-start justify-center pointer-events-none" style={{ paddingTop: qtd > 3 ? '6%' : '12%', perspective: 1400 }}>
        <div className="mini-grade" style={{ width: qtd > 3 ? '46%' : '58%', gridTemplateColumns: 'repeat(3, 1fr)', transform: `rotateX(${giro.x}deg) rotateY(${giro.y}deg)`, transition: transicaoGiro(animando) }}>
          {lista.map((f, i) => (
            <div key={i} className="mini">
              {/* laterais: cada quadrinho é uma caixa com profundidade real */}
              {['dir', 'esq', 'topo', 'baixo'].map((l) => <div key={l} className={`mini-lado mini-lado-${l}`} />)}
              <div className="mini-face face-oculta" style={{ backgroundImage: `url(${f.mini})`, animation: `mini-surge .9s ${i * 0.12}s ease both` }} />
              <div className="mini-face face-oculta mini-verso"><span>MAC FROIS</span></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ——— Álbum ———
   Cada página é um quadrado (álbum 30 × 30). As caixas usam % da página.
   "pano" = foto panorâmica que atravessa as duas páginas (metade em cada lado). */
type Caixa = { f: number; l: number; t: number; w: number; h: number; pano?: 'esq' | 'dir'; leg?: string };
type Pagina = Caixa[];

// Lâminas (página da esquerda, página da direita).
const LAMINAS: [Pagina, Pagina][] = [
  // 1. Foto inteira sangrada | vertical 9:16 com duas quadradas ao lado
  [[{ f: 0, l: 0, t: 0, w: 100, h: 100 }],
   [{ f: 1, l: 8, t: 9, w: 46, h: 82 }, { f: 2, l: 58, t: 9, w: 34, h: 39 }, { f: 3, l: 58, t: 52, w: 34, h: 39 }]],
  // 2. Panorâmica no centro atravessando a dobra, com uma foto em cada ponta
  [[{ f: 4, l: 6, t: 26, w: 22, h: 48 }, { f: 5, l: 32, t: 14, w: 68, h: 72, pano: 'esq' }],
   [{ f: 5, l: 0, t: 14, w: 68, h: 72, pano: 'dir' }, { f: 6, l: 72, t: 26, w: 22, h: 48 }]],
  // 3. Página clássica com respiro | foto inteira
  [[{ f: 7, l: 22, t: 16, w: 56, h: 60, leg: 'Novembro de 2026' }],
   [{ f: 8, l: 0, t: 0, w: 100, h: 100 }]],
  // 4. Grade de quatro | vertical centralizada
  [[{ f: 9, l: 8, t: 8, w: 40, h: 40 }, { f: 10, l: 52, t: 8, w: 40, h: 40 }, { f: 11, l: 8, t: 52, w: 40, h: 40 }, { f: 12, l: 52, t: 52, w: 40, h: 40 }],
   [{ f: 13, l: 24, t: 8, w: 52, h: 84 }]],
];

const PaginaAlbum: React.FC<{ pagina: Pagina; fotos: FotoGaleria[] }> = ({ pagina, fotos }) => (
  <div className="absolute inset-0 album-papel">
    {pagina.map((c, i) => {
      const foto = fotos[c.f % fotos.length];
      const estiloPano: React.CSSProperties = c.pano
        ? { backgroundSize: '200% auto', backgroundPosition: c.pano === 'esq' ? '0% 30%' : '100% 30%' }
        : {};
      return (
        <React.Fragment key={i}>
          <div className="absolute bg-cover" style={{ left: `${c.l}%`, top: `${c.t}%`, width: `${c.w}%`, height: `${c.h}%`, backgroundImage: `url(${foto.grande})`, backgroundPosition: 'center 25%', ...estiloPano }} />
          {c.leg && <p className="absolute left-0 right-0 text-center gal-serif italic text-[#6b6258]" style={{ top: `${c.t + c.h + 6}%`, fontSize: 'clamp(7px,1.1vw,13px)' }}>{c.leg}</p>}
        </React.Fragment>
      );
    })}
  </div>
);

const CapaCouro: React.FC<{ cliente: string }> = ({ cliente }) => (
  <div className="absolute inset-0 couro grid place-items-center">
    <div className="couro-costura" />
    <div className="text-center px-4">
      <p className="queimado tracking-[0.45em] uppercase" style={{ fontSize: 'clamp(6px,.9vw,10px)' }}>Mac Frois</p>
      <p className="queimado gal-serif italic mt-2" style={{ fontSize: 'clamp(22px,4.2vw,52px)', lineHeight: 1 }}>{cliente}</p>
      <div className="queimado-linha mx-auto mt-3" />
    </div>
  </div>
);

const ESPESSURA_ALBUM = 38; // px: álbum fechado (capas de couro + miolo)
const CAPA_ALBUM = 7;       // px: cada metade nunca fica mais fina que a própria capa

/** O "corpo" de uma metade do álbum: bordas do miolo, contracapa de couro e, fechado, a lombada. */
const BlocoAlbum: React.FC<{ lado: 'esq' | 'dir'; espessura: number; visivel: boolean; lombada?: boolean }> = ({ lado, espessura: d, visivel, lombada }) => (
  <div className="album-bloco" style={{ left: lado === 'esq' ? 0 : '50%', visibility: visivel ? 'visible' : 'hidden' }}>
    <div className="album-corpo album-contracapa" style={{ inset: 0, transform: `translateZ(${-d}px) rotateY(180deg)` }}>
      <div className="absolute inset-0 couro" />
      <div className="couro-costura" />
      {lado === 'dir' && <p className="queimado absolute inset-x-0 bottom-[12%] text-center tracking-[0.45em] uppercase" style={{ fontSize: 'clamp(6px,.8vw,9px)' }}>Mac Frois</p>}
    </div>
    <div className="album-corpo album-borda-v" style={{ width: d, height: '100%', top: 0, left: lado === 'dir' ? '100%' : 0, marginLeft: -d / 2, transform: `translateZ(${-d / 2}px) rotateY(90deg)` }} />
    {[0, 100].map((t) => (
      <div key={t} className="album-corpo album-borda-h" style={{ height: d, width: '100%', left: 0, top: `${t}%`, marginTop: -d / 2, transform: `translateZ(${-d / 2}px) rotateX(90deg)` }} />
    ))}
    {lombada && <div className="album-corpo couro-lombada" style={{ width: d, height: '100%', top: 0, left: 0, marginLeft: -d / 2, transform: `translateZ(${-d / 2}px) rotateY(-90deg)` }} />}
  </div>
);

const Album: React.FC<{ fotos: FotoGaleria[]; cliente: string }> = ({ fotos, cliente }) => {
  const { giro, handlers, animando, irPara, foiArraste, mostrandoVerso } = useGiro({ x: 16, y: -18 });
  const n = LAMINAS.length;
  const [viradas, setViradas] = useState(0); // 0 = fechado; n = última lâmina aberta
  const virar = () => {
    if (foiArraste()) return;
    if (mostrandoVerso()) return irPara({ x: 16, y: -18 }); // de costas, o toque primeiro traz a frente
    setViradas((v) => (v >= n ? 0 : v + 1));
  };
  // Ao folhear, a espessura passa aos poucos da metade direita para a esquerda.
  const parte = (fracao: number) => CAPA_ALBUM + (ESPESSURA_ALBUM - CAPA_ALBUM) * fracao;
  const fechado = viradas === 0;

  // Folha i: frente = (i === 0 ? capa : página direita da lâmina i-1); verso = página esquerda da lâmina i.
  return (
    <div className="parede parede-azul w-full aspect-[4/3] md:aspect-[16/9] grid place-items-center select-none touch-none cursor-grab active:cursor-grabbing" {...handlers} onClick={virar}>
      <div className="luz" />
      <div onClick={(e) => e.stopPropagation()}>
        <BotoesGiro verso={mostrandoVerso()} onVirar={() => irPara({ x: 12, y: giro.y + 180 })} onFrente={() => irPara({ x: 16, y: -18 })} />
      </div>
      <div className="relative z-[2] w-full grid place-items-center" style={{ perspective: 1600 }}>
      <div className="album relative" style={{ width: '74%', aspectRatio: '2 / 1', transform: `rotateX(${giro.x}deg) rotateY(${giro.y}deg) translateX(${fechado ? '-25%' : '0'})`, transition: `${transicaoGiro(animando)}`, transitionProperty: 'transform' }}>
        <BlocoAlbum lado="esq" espessura={parte(viradas / n)} visivel={!fechado} />
        <BlocoAlbum lado="dir" espessura={parte((n - viradas) / n)} visivel lombada={fechado} />
        <div className="album-base">
          <div className="w-1/2 h-full relative" style={{ visibility: fechado ? 'hidden' : 'visible' }}><div className="absolute inset-0 couro" /></div>
          <div className="w-1/2 h-full relative"><PaginaAlbum pagina={LAMINAS[n - 1][1]} fotos={fotos} /></div>
        </div>
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className={`album-pagina ${i < viradas ? 'virada' : ''}`} style={{ zIndex: i < viradas ? i + 1 : n - i + 1 }}>
            <div className="album-face">
              {i === 0 ? <CapaCouro cliente={cliente} /> : <PaginaAlbum pagina={LAMINAS[i - 1][1]} fotos={fotos} />}
            </div>
            <div className="album-face verso"><PaginaAlbum pagina={LAMINAS[i][0]} fotos={fotos} /></div>
          </div>
        ))}
      </div>
      </div>
      <p className="absolute bottom-2 left-0 right-0 text-center text-[9px] tracking-[0.3em] uppercase text-zinc-400 z-[4] pointer-events-none">
        {viradas === 0 ? 'Toque para abrir · arraste para girar' : viradas >= n ? 'Toque para fechar' : `Lâmina ${viradas} de ${n} · toque para folhear`}
      </p>
    </div>
  );
};

/* ——— Vitrine ——— */
type Aba = 'quadro' | 'mini' | 'album';

export const Produtos: React.FC<{
  destaque: FotoGaleria;
  escolhidas: FotoGaleria[];
  todas: FotoGaleria[];
  cliente: string;
  carrinho: Carrinho;
  setCarrinho: (c: Carrinho) => void;
  onContinuar: () => void;
  /** Loja depois da entrega: só quadros e álbum, sem "seguir só com as fotos"; o cliente escolhe as fotos pelo seletor. */
  modoLoja?: boolean;
  seletor?: React.ReactNode;
}> = ({ destaque, escolhidas, todas, cliente, carrinho, setCarrinho, onContinuar, modoLoja, seletor }) => {
  const [aba, setAba] = useState<Aba>('quadro');
  const [tamanho, setTamanho] = useState(carrinho.quadro?.tamanho ?? 'q50');
  const [acabamento, setAcabamento] = useState(carrinho.quadro?.acabamento ?? 'preto');
  const [mini, setMini] = useState(carrinho.mini ?? 'mini3');
  const fotos = escolhidas.length ? escolhidas : [destaque];
  // O álbum precisa de várias fotos: começa pelas escolhidas e completa com as demais da sessão.
  const fotosAlbum = [...fotos, ...todas.filter((f) => !fotos.includes(f))];

  const abas: { id: Aba; nome: string; icone: React.ReactNode; noCarrinho: boolean }[] = [
    { id: 'quadro', nome: 'Quadro', icone: <Frame size={16} />, noCarrinho: !!carrinho.quadro },
    { id: 'mini', nome: 'Mini-quadros', icone: <Grid3x3 size={16} />, noCarrinho: !!carrinho.mini },
    { id: 'album', nome: 'Álbum', icone: <BookOpen size={16} />, noCarrinho: !!carrinho.album },
  ];

  const precoQuadro = QUADRO_TAMANHOS.find((t) => t.id === tamanho)!.preco;
  const precoMini = MINI_QUADROS.find((m) => m.id === mini)!.preco;

  const Botao: React.FC<{ ativo: boolean; preco: number; onClick: () => void }> = ({ ativo, preco, onClick }) => (
    <>
      <button
        onClick={onClick}
        className={`w-full inline-flex items-center justify-center gap-3 px-6 py-4 text-[11px] font-semibold uppercase tracking-[0.2em] whitespace-nowrap transition-all duration-500 ${ativo ? 'bg-[#d4a54a] text-black' : 'border border-[#d4a54a] text-[#f0cf86] hover:bg-[#d4a54a] hover:text-black'}`}
      >
        {ativo ? <Check size={16} /> : <Plus size={16} />}
        {ativo ? 'No seu pedido' : `Levar também · ${brl(preco)}`}
      </button>
      {ativo && (
        <button onClick={onClick} className="mt-3 w-full text-center text-[11px] text-zinc-500 hover:text-zinc-200 underline underline-offset-4 decoration-zinc-700">
          Remover do pedido
        </button>
      )}
    </>
  );

  // Resumo do que foi adicionado (para a barra de baixo deixar claro que produtos são opcionais).
  const adicionados = [
    carrinho.quadro && (QUADRO_TAMANHOS.find((t) => t.id === carrinho.quadro!.tamanho)?.preco ?? 0),
    carrinho.mini && (MINI_QUADROS.find((m) => m.id === carrinho.mini)?.preco ?? 0),
    carrinho.album && ALBUM.preco,
  ].filter((v): v is number => typeof v === 'number');
  const totalProdutos = adicionados.reduce((s, v) => s + v, 0);
  const seguirSemProdutos = () => { setCarrinho({}); onContinuar(); };

  return (
    <section className="max-w-6xl mx-auto px-4 md:px-8 pt-28 pb-40">
      <div className="text-center mb-10 ab-surge">
        <p className="gal-caps text-[#d4a54a]">Leve para casa</p>
        <h2 className="gal-serif text-4xl md:text-6xl mt-4 text-white">Sua melhor foto merece sair da tela.</h2>
        <p className="mt-4 text-sm text-zinc-400 max-w-xl mx-auto font-light leading-relaxed">
          Veja como ela fica na parede, do jeito que vai chegar até você. Impressão fine art, acabamento feito à mão.
        </p>
        {!modoLoja && <p className="mt-5 text-xs text-zinc-500">
          É opcional: as fotos do seu pacote já estão garantidas.{' '}
          <button onClick={seguirSemProdutos} className="text-zinc-300 hover:text-white underline underline-offset-4 decoration-zinc-600">
            Seguir só com as minhas fotos
          </button>
        </p>}
      </div>

      <div className="flex justify-center gap-2 mb-6" role="tablist">
        {abas.map((a) => (
          <button
            key={a.id}
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
            className={`relative inline-flex items-center gap-2 px-4 md:px-6 py-3 text-[10px] md:text-[11px] uppercase tracking-[0.25em] border transition-colors ${aba === a.id ? 'border-[#d4a54a] text-[#f0cf86]' : 'border-zinc-800 text-zinc-400 hover:text-white'}`}
          >
            {a.icone}{a.nome}
            {a.noCarrinho && <span className="absolute -top-1.5 -right-1.5 w-3 h-3 rounded-full bg-[#d4a54a]" />}
          </button>
        ))}
      </div>

      {seletor}

      {aba === 'quadro' && (
        <div className="grid md:grid-cols-[1.6fr_1fr] gap-6 md:gap-10 items-start">
          <Quadro3D foto={destaque} tamanho={tamanho} acabamento={acabamento} />
          <div>
            <p className="gal-caps text-zinc-500 mb-3">Tamanho</p>
            <div className="space-y-2">
              {QUADRO_TAMANHOS.map((t) => (
                <button key={t.id} onClick={() => setTamanho(t.id)} className={`cartao-prod w-full text-left px-5 py-4 flex justify-between items-center ${tamanho === t.id ? 'ativo' : ''}`}>
                  <span><span className="block text-white text-sm">{t.nome}</span><span className="block text-zinc-500 text-xs mt-1">{t.detalhe}</span></span>
                  <span className="text-[#f0cf86] text-sm">{brl(t.preco)}</span>
                </button>
              ))}
            </div>
            <p className="gal-caps text-zinc-500 mt-6 mb-3">Moldura</p>
            <div className="flex gap-3">
              {QUADRO_ACABAMENTOS.map((a) => (
                <button key={a.id} onClick={() => setAcabamento(a.id)} title={a.nome} aria-label={a.nome}
                  className={`w-11 h-11 rounded-full border-2 transition-transform ${acabamento === a.id ? 'border-[#f0cf86] scale-110' : 'border-zinc-700'}`}
                  style={{ background: a.cor }} />
              ))}
            </div>
            <p className="text-xs text-zinc-500 mt-2">{QUADRO_ACABAMENTOS.find((a) => a.id === acabamento)!.nome}</p>
            <div className="mt-8">
              <Botao
                ativo={!!carrinho.quadro && carrinho.quadro.tamanho === tamanho && carrinho.quadro.acabamento === acabamento}
                preco={precoQuadro}
                onClick={() => setCarrinho({ ...carrinho, quadro: carrinho.quadro && carrinho.quadro.tamanho === tamanho && carrinho.quadro.acabamento === acabamento ? undefined : { tamanho, acabamento } })}
              />
            </div>
          </div>
        </div>
      )}

      {aba === 'mini' && (
        <div className="grid md:grid-cols-[1.6fr_1fr] gap-6 md:gap-10 items-start">
          <MiniQuadros fotos={fotos} qtd={mini === 'mini6' ? 6 : 3} />
          <div>
            <p className="text-sm text-zinc-400 font-light leading-relaxed mb-5">Suas fotos preferidas, juntas, contando a sessão inteira numa parede.</p>
            <div className="space-y-2">
              {MINI_QUADROS.map((m) => (
                <button key={m.id} onClick={() => setMini(m.id)} className={`cartao-prod w-full text-left px-5 py-4 flex justify-between items-center ${mini === m.id ? 'ativo' : ''}`}>
                  <span><span className="block text-white text-sm">{m.nome}</span><span className="block text-zinc-500 text-xs mt-1">{m.detalhe}</span></span>
                  <span className="text-[#f0cf86] text-sm">{brl(m.preco)}</span>
                </button>
              ))}
            </div>
            <div className="mt-8">
              <Botao ativo={carrinho.mini === mini} preco={precoMini} onClick={() => setCarrinho({ ...carrinho, mini: carrinho.mini === mini ? undefined : mini })} />
            </div>
          </div>
        </div>
      )}

      {aba === 'album' && (
        <div className="grid md:grid-cols-[1.6fr_1fr] gap-6 md:gap-10 items-start">
          <Album fotos={fotosAlbum} cliente={cliente} />
          <div>
            <p className="text-white text-lg gal-serif">{ALBUM.nome}</p>
            <p className="text-zinc-500 text-xs mt-1">{ALBUM.detalhe}</p>
            <p className="text-sm text-zinc-400 font-light leading-relaxed mt-4">Capa em couro legítimo com o seu nome marcado a fogo. Diagramado por mim com as suas fotos. Você aprova o layout antes da impressão.</p>
            <p className="text-[#f0cf86] text-2xl mt-6">{brl(ALBUM.preco)}</p>
            <p className="text-zinc-500 text-xs">no Pix, ou no cartão em até 12× (com a taxa do cartão)</p>
            <div className="mt-8">
              <Botao ativo={!!carrinho.album} preco={ALBUM.preco} onClick={() => setCarrinho({ ...carrinho, album: !carrinho.album })} />
            </div>
          </div>
        </div>
      )}

      <div className="fixed bottom-0 inset-x-0 z-40 barra">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            {adicionados.length === 0 ? (
              <>
                <p className="text-sm text-white">Nenhum produto adicionado</p>
                <p className="text-[11px] text-zinc-500 mt-0.5">{modoLoja ? 'Escolha o quadro, os mini-quadros ou o álbum.' : 'Produtos são opcionais. Escolha só o que fizer sentido para você.'}</p>
              </>
            ) : (
              <>
                <p className="text-sm text-white">{adicionados.length} produto{adicionados.length > 1 ? 's' : ''} no pedido · <span className="text-[#f0cf86]">{brl(totalProdutos)}</span></p>
                <button onClick={modoLoja ? () => setCarrinho({}) : seguirSemProdutos} className="text-[11px] text-zinc-500 hover:text-zinc-200 underline underline-offset-4 decoration-zinc-700 mt-0.5">
                  {modoLoja ? 'Tirar todos' : 'Tirar todos e seguir só com as fotos'}
                </button>
              </>
            )}
          </div>
          <button onClick={onContinuar} disabled={!!modoLoja && adicionados.length === 0}
            className="shrink-0 ml-auto bg-white text-black px-5 md:px-8 py-4 text-[10px] md:text-[11px] font-semibold uppercase tracking-[0.25em] hover:bg-[#f0cf86] transition-colors disabled:opacity-40 disabled:hover:bg-white">
            {adicionados.length === 0 ? (modoLoja ? 'Revisar meu pedido' : 'Continuar só com as fotos') : 'Revisar meu pedido'}
          </button>
        </div>
      </div>
    </section>
  );
};
