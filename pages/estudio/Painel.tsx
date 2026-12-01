// Visual das telas Galerias e Clientes: fundo vivo, saudação, cartões de resumo e miniaturas.
import React, { useEffect, useState } from 'react';

/** Retratos do próprio portfólio (já públicos no site): nenhuma foto de cliente vai para o fundo. */
const RETRATOS = ['governante-comando', 'criador-retrato', 'sabio-biblioteca', 'explorador-retrato', 'mago-sala', 'cuidador-retrato', 'rebelde-frontal']
  .map((n) => `/jornada/${n}.webp`);
const TROCA = 9000;
const BRILHOS = Array.from({ length: 22 }, (_, i) => ({ left: `${(i * 43) % 100}%`, top: `${25 + ((i * 31) % 75)}%`, animationDelay: `${(i * 0.9) % 12}s` }));

export const FundoVivo: React.FC = () => {
  const [passo, setPasso] = useState(0);
  const fundo = React.useRef<HTMLDivElement>(null);
  const calmo = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (calmo) return;
    const relogio = window.setInterval(() => { if (document.visibilityState === 'visible') setPasso((p) => p + 1); }, TROCA);
    // O fundo acompanha o mouse de leve e uma luz dourada segue o ponteiro.
    let quadro = 0;
    const mover = (e: PointerEvent) => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const el = fundo.current;
        if (!el) return;
        el.style.setProperty('--x', `${(e.clientX / window.innerWidth - 0.5).toFixed(3)}`);
        el.style.setProperty('--y', `${(e.clientY / window.innerHeight - 0.5).toFixed(3)}`);
        el.style.setProperty('--px', `${e.clientX}px`);
        el.style.setProperty('--py', `${e.clientY}px`);
      });
    };
    window.addEventListener('pointermove', mover, { passive: true });
    return () => { window.clearInterval(relogio); window.removeEventListener('pointermove', mover); cancelAnimationFrame(quadro); };
  }, [calmo]);

  const atual = passo % RETRATOS.length;
  const anterior = (atual + RETRATOS.length - 1) % RETRATOS.length;
  const proximo = (atual + 1) % RETRATOS.length;
  // Só três imagens por vez na tela: a que sai, a que está e a que já vai carregando.
  const camadas = (classe: string) => [anterior, atual, proximo].map((i) => (
    <div key={i} className={`${classe} ${i === atual ? 'ativa' : ''}`} style={{ backgroundImage: `url(${RETRATOS[i]})` }} />
  ));

  return (
    <div ref={fundo} className="fundo-vivo" aria-hidden="true">
      <div className="vivo-desfoque">{camadas('vivo-foto')}</div>
      <div className="vivo-veu" />
      <div className="vivo-retrato">{camadas('vivo-foto')}</div>
      <div className="vivo-luz" />
      <div className="vivo-brilhos">{BRILHOS.map((b, i) => <i key={i} style={b} />)}</div>
    </div>
  );
};

const saudacao = () => {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde';
};

export const Cabecalho: React.FC<{ titulo: string; texto: string; acao: React.ReactNode }> = ({ titulo, texto, acao }) => (
  <div className="pt-6 md:pt-12">
    <p className="vivo-surge text-[11px] uppercase tracking-[0.4em] text-[#d4a54a]">
      {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
    </p>
    <p className="vivo-surge font-serif italic text-4xl md:text-6xl text-white mt-3" style={{ animationDelay: '.12s' }}>{saudacao()}, Mac.</p>
    <div className="vivo-surge mt-8 flex flex-wrap items-end justify-between gap-4" style={{ animationDelay: '.24s' }}>
      <div><h1 className="font-serif text-2xl text-white">{titulo}</h1><p className="text-sm text-zinc-400 mt-1">{texto}</p></div>
      {acao}
    </div>
  </div>
);

export type Cartao = { id: string; rotulo: string; valor: number | null; cor: string; destaque?: boolean };

/** Cartões de resumo que também filtram a lista (clicar de novo volta a mostrar tudo). */
export const Cartoes: React.FC<{ itens: Cartao[]; ativo: string; onEscolher: (id: string) => void }> = ({ itens, ativo, onEscolher }) => (
  <div className={`mt-6 grid grid-cols-2 gap-3 ${itens.length > 4 ? 'md:grid-cols-5' : 'md:grid-cols-4'}`}>
    {itens.map((c, i) => (
      <button key={c.id} onClick={() => onEscolher(ativo === c.id ? '' : c.id)} aria-pressed={ativo === c.id}
        className={`cartao-vivo vivo-surge text-left p-4 md:p-5 ${ativo === c.id ? 'ligado' : ''} ${c.destaque && c.valor ? 'chama' : ''}`} style={{ animationDelay: `${0.32 + i * 0.08}s` }}>
        <span className={`block font-serif text-4xl ${c.valor ? c.cor : 'text-zinc-600'}`}>{c.valor ?? '·'}</span>
        <span className="block mt-2 text-[10px] uppercase tracking-[0.2em] text-zinc-400">{c.rotulo}</span>
      </button>
    ))}
  </div>
);

export const Mini: React.FC<{ src?: string | null; nome: string; redonda?: boolean }> = ({ src, nome, redonda }) => (
  <span className={`shrink-0 grid place-items-center overflow-hidden border border-[#d4a54a]/40 bg-zinc-900 ${redonda ? 'w-12 h-12 rounded-full' : 'w-12 h-16'}`}>
    {src
      ? <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" style={{ objectPosition: '50% 20%' }} />
      : <span className="font-serif text-lg text-[#d4a54a]" aria-hidden="true">{nome.trim().charAt(0).toUpperCase()}</span>}
  </span>
);

/** Texto sem acento e em minúsculas, para a busca. */
export const simples = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
