// Entrega: a galeria final do cliente, com download das fotos tratadas.
import React, { useEffect, useRef, useState } from 'react';
import { Download, Check, Volume2, VolumeX, Film, LayoutGrid, GalleryVerticalEnd, FolderDown, X, Clock, Lock, Star, MessageCircle, Loader2, Frame } from 'lucide-react';
import { trilha } from '../galeria/trilha';
import { LINK_AVALIACAO_GOOGLE } from '../../components/AvalieGoogle';
import type { DadosEntrega, Foto } from './tipos';
import { baixarFoto, baixarUmaDeVarias, baixarPasta } from './baixar';
import { Ampliada, Cinema } from './Visores';
import '../galeria/galeria.css';
import './entrega.css';

const WHATSAPP = 'https://wa.me/5548996231894';
const dataCurta = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const peso = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

const BotaoSom: React.FC = () => {
  const [ligado, setLigado] = useState(trilha.ligada());
  useEffect(() => trilha.ouvir(setLigado) as () => void, []);
  return <button className="ent-icone" onClick={() => trilha.alternar()} aria-label={ligado ? 'Desligar trilha' : 'Ligar trilha'}>{ligado ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>;
};

/* ——— Abertura ——— */
const Abertura: React.FC<{ d: DadosEntrega; onEntrar: () => void }> = ({ d, onEntrar }) => {
  const CAPAS = d.fotos.slice(0, 3).map((f) => f.grande);
  const [capa, setCapa] = useState(0);
  const [saindo, setSaindo] = useState(false);
  useEffect(() => { const t = setInterval(() => setCapa((c) => (c + 1) % CAPAS.length), 6000); return () => clearInterval(t); }, [CAPAS.length]);
  const entrar = (som: boolean) => { if (som) trilha.iniciar(); setSaindo(true); setTimeout(onEntrar, 1200); };
  return (
    <section className={`ent-abertura ${saindo ? 'sai' : ''}`}>
      {CAPAS.map((c, i) => <div key={c} className={`ent-capa ${i === capa ? 'ativa' : ''}`}><div style={{ backgroundImage: `url(${c})` }} /><img src={c} alt="" /></div>)}
      <div className="ent-capa-veu" />
      <div className="relative h-full flex flex-col items-center justify-end md:justify-center md:items-start text-center md:text-left px-6 md:px-[8vw] pb-12 md:pb-0">
        <p className="gal-caps text-[#d4a54a] ab-surge">Mac Frois · Estúdio de Retratos</p>
        <h1 className="gal-serif italic text-6xl md:text-8xl text-white mt-5 ab-surge" style={{ animationDelay: '.3s' }}>{d.cliente},</h1>
        <p className="gal-serif text-2xl md:text-4xl text-white mt-2 ab-surge" style={{ animationDelay: '.6s' }}>obrigado pela confiança.</p>
        <p className="mt-5 text-sm text-zinc-300 font-light max-w-sm leading-relaxed ab-surge" style={{ animationDelay: '.9s' }}>
          Suas {d.fotos.length} fotos finais estão prontas. Preparei uma exposição só sua. Entre com calma e leve cada imagem com você.
        </p>
        <div className="mt-9 flex flex-col items-center md:items-start gap-4 ab-surge" style={{ animationDelay: '1.2s' }}>
          <button className="ent-botao !px-10 !py-5" onClick={() => entrar(true)}><Volume2 size={16} /> Entrar na exposição</button>
          <button className="text-[10px] uppercase tracking-[0.3em] text-zinc-400 hover:text-white" onClick={() => entrar(false)}>Entrar em silêncio</button>
        </div>
        <p className="mt-8 inline-flex items-center gap-2 text-xs text-[#f0cf86] ab-surge" style={{ animationDelay: '1.5s' }}><Clock size={13} /> Download disponível até {dataCurta(d.ate)}</p>
      </div>
    </section>
  );
};

/* ——— Uma foto na parede: tocar amplia; a setinha baixa; o círculo seleciona ——— */
type Acoes = { marcadas: Set<string>; baixadas: Set<string>; marcar: (id: string) => void; baixar: (f: Foto) => void; abrir: (f: Foto) => void };
const Peca: React.FC<{ f: Foto; src: string } & Acoes> = ({ f, src, marcadas, baixadas, marcar, baixar, abrir }) => {
  const ref = useRef<HTMLElement>(null);
  const [vista, setVista] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVista(true); o.disconnect(); } }, { rootMargin: '0px 0px -8% 0px' });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  const sel = marcadas.has(f.id), ja = baixadas.has(f.id);
  return (
    <figure ref={ref} className={`ent-peca ${vista ? 'vista' : ''} ${sel ? 'sel' : ''} ${marcadas.size ? 'escolhendo' : ''}`}>
      <button className="ent-peca-foto" onClick={() => abrir(f)} aria-label={`Ampliar ${f.nome}`}><img src={src} alt={f.nome} loading="lazy" /></button>
      <button className="ent-marca" onClick={() => marcar(f.id)} aria-pressed={sel} aria-label={`Selecionar ${f.nome}`}><Check size={15} strokeWidth={3} /></button>
      <button className={`ent-baixa ${ja ? 'feita' : ''}`} onClick={() => baixar(f)} aria-label={`Baixar ${f.nome}`} title={ja ? 'Já baixada. Clique para baixar de novo' : 'Baixar em alta'}>
        {ja ? <Check size={17} /> : <Download size={17} />}
      </button>
    </figure>
  );
};

const Prazos: React.FC<{ d: DadosEntrega }> = ({ d }) => (
  <section className="max-w-5xl mx-auto px-5 py-16 grid md:grid-cols-3 gap-4" aria-label="Prazos">
    {[
      [`Até ${dataCurta(d.ate)}`, 'Download na galeria', `Você tem ${d.dias} dias para ver e baixar. Depois, a galeria é fechada.`],
      [`${d.diasGuarda} dias`, 'Guarda dos arquivos', `Em ${dataCurta(d.apagarEm)}, os arquivos e as cópias de segurança são excluídos, com remoção definitiva em até 30 dias. Depois dessa data, não garantimos a recuperação.`],
      ['Agora', 'Guarde uma cópia', 'Baixe assim que receber, confira se os arquivos abrem e guarde em local seguro.'],
    ].map(([destaque, titulo, texto]) => (
      <div key={titulo} className="border border-[#d4a54a]/30 p-6">
        <p className="gal-serif text-3xl text-[#f0cf86]">{destaque}</p>
        <p className="gal-caps text-white mt-3">{titulo}</p>
        <p className="text-xs text-zinc-400 mt-3 leading-relaxed">{texto}</p>
      </div>
    ))}
    <a className="md:col-span-3 text-center text-xs text-zinc-500 underline underline-offset-4" href="/politica-de-privacidade.html" target="_blank" rel="noreferrer">Política de Privacidade</a>
  </section>
);

export const Encerrada: React.FC<{ fundo?: string }> = ({ fundo }) => (
  <section className="min-h-screen grid place-items-center text-center px-6 relative overflow-hidden">
    {fundo && <div className="ent-encerrada-fundo" style={{ backgroundImage: `url("${fundo}")` }} />}
    <div className="relative">
      <Lock className="mx-auto text-[#d4a54a]" />
      <h2 className="gal-serif italic text-4xl md:text-6xl text-white mt-6">Esta exposição foi encerrada.</h2>
      <p className="text-sm text-zinc-400 mt-5 max-w-md mx-auto">O prazo para download terminou. Se precisar de ajuda, fale comigo.</p>
      <a className="ent-botao mt-8" href={WHATSAPP} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Falar com o Mac</a>
    </div>
  </section>
);

/** aoBaixar: avisa o servidor que o cliente iniciou um download (códigos das fotos, ou "zip"). Só informa; nunca atrapalha o download. */
export const Exposicao: React.FC<{ d: DadosEntrega; extra?: React.ReactNode; aoBaixar?: (ids: string[]) => void; aoQuadros?: () => void }> = ({ d, extra, aoBaixar, aoQuadros }) => {
  const FOTOS = d.fotos, SALAS = d.salas;
  const pasta = (f: Foto) => `${f.sala + 1} - ${SALAS[f.sala].nome}`;
  const [entrou, setEntrou] = useState(false);
  const [modo, setModo] = useState<'exposicao' | 'miniaturas'>('exposicao');
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [baixadas, setBaixadas] = useState<Set<string>>(new Set());
  const [aberta, setAberta] = useState<number | null>(null);
  const [cinema, setCinema] = useState(false);
  const [andamento, setAndamento] = useState<{ texto: string; feitas: number; total: number } | null>(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => { document.title = `${d.cliente} · Suas fotos · Mac Frois`; return () => trilha.parar(); }, [d.cliente]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 6000); return () => clearTimeout(t); }, [aviso]);

  const anotar = (id: string) => { setBaixadas((s) => new Set(s).add(id)); aoBaixar?.([id]); };
  const acoes: Acoes = {
    marcadas, baixadas,
    marcar: (id) => setMarcadas((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }),
    baixar: (f) => { baixarFoto(f); anotar(f.id); setAviso('Download iniciado. A foto vai para a pasta de downloads do seu aparelho.'); },
    abrir: (f) => setAberta(FOTOS.findIndex((x) => x.id === f.id)),
  };

  const baixarMarcadas = async (lista = FOTOS.filter((f) => marcadas.has(f.id))) => {
    if (andamento) return;
    for (const [i, f] of lista.entries()) {
      setAndamento({ texto: 'Baixando as fotos', feitas: i + 1, total: lista.length });
      baixarUmaDeVarias(f); anotar(f.id);
      await esperar(d.zips ? 1200 : 700);
    }
    setAndamento(null);
    setMarcadas(new Set());
    setAviso('Downloads enviados. Se o navegador perguntar, permita baixar vários arquivos.');
  };

  const baixarTodas = async () => {
    if (andamento) return;
    try {
      setAndamento({ texto: 'Preparando a sua pasta', feitas: 0, total: FOTOS.length });
      await baixarPasta(FOTOS, pasta, (feitas) => setAndamento({ texto: 'Preparando a sua pasta', feitas, total: FOTOS.length }));
      setBaixadas(new Set(FOTOS.map((f) => f.id))); aoBaixar?.(FOTOS.map((f) => f.id));
      setAviso('Pasta pronta: “Mac Frois - Suas Fotos.zip”. Abra o arquivo para extrair as fotos.');
    } catch { setAviso('Não consegui montar a pasta. Confira a internet e tente de novo.'); }
    finally { setAndamento(null); }
  };

  return (
    <main className="gal ent">
      {!entrou && <Abertura d={d} onEntrar={() => { setEntrou(true); window.scrollTo(0, 0); }} />}

      <header className="ent-topo">
        <div className="min-w-0">
          <p className="font-serif text-lg text-white leading-none">MAC <span className="text-[#d4a54a]">FROIS</span></p>
          <p className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase mt-1 truncate">{d.titulo}</p>
        </div>
        <p className="hidden md:inline-flex items-center gap-2 text-xs text-[#f0cf86]"><Clock size={13} /> {d.dias} dias para baixar · até {dataCurta(d.ate)}</p>
        <BotaoSom />
      </header>

      <section className="text-center px-5 pt-28 pb-8">
        <p className="gal-caps text-[#d4a54a]">A sua exposição</p>
        <h2 className="gal-serif italic text-5xl md:text-7xl text-white mt-4">{d.cliente}</h2>
        <p className="mt-4 text-sm text-zinc-400">{FOTOS.length} fotos em alta resolução{SALAS.length > 1 && ` · ${SALAS.length} salas`}{baixadas.size > 0 && ` · ${baixadas.size} baixada${baixadas.size > 1 ? 's' : ''}`}</p>
        <p className="md:hidden mt-3 inline-flex items-center gap-2 text-xs text-[#f0cf86]"><Clock size={13} /> Baixe até {dataCurta(d.ate)}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {!d.zips && <button className="ent-botao" onClick={baixarTodas} disabled={!!andamento}><FolderDown size={15} /> Baixar todas em uma pasta</button>}
          {d.zips?.length === 0 && <button className="ent-botao" onClick={() => baixarMarcadas(FOTOS)} disabled={!!andamento}><FolderDown size={15} /> Baixar todas, uma por uma</button>}
          {d.zips?.map((z) => (
            <a key={z.url} className="ent-botao" href={z.url} rel="noreferrer" onClick={() => aoBaixar?.(['zip'])}>
              <FolderDown size={15} /> {d.zips!.length > 1 ? z.nome.replace(/\.zip$/i, '') : 'Baixar todas em um arquivo'} · {peso(z.tamanho)}
            </a>
          ))}
          <button className="ent-botao-linha" onClick={() => setCinema(true)}><Film size={15} /> Modo cinema</button>
        </div>
        {!!d.zips?.length && <p className="mt-4 text-xs text-zinc-500 max-w-md mx-auto">Se o Google pedir confirmação, toque em “baixar mesmo assim”. São as suas fotos.</p>}
      </section>

      <nav className="ent-modos" aria-label="Forma de ver">
        <button className={modo === 'exposicao' ? 'ativo' : ''} onClick={() => setModo('exposicao')}><GalleryVerticalEnd size={14} /> Exposição</button>
        <button className={modo === 'miniaturas' ? 'ativo' : ''} onClick={() => setModo('miniaturas')}><LayoutGrid size={14} /> Miniaturas</button>
        <button onClick={() => setMarcadas(marcadas.size === FOTOS.length ? new Set() : new Set(FOTOS.map((f) => f.id)))}>
          <Check size={14} /> {marcadas.size === FOTOS.length ? 'Limpar' : 'Todas'}
        </button>
      </nav>

      {modo === 'miniaturas' ? (
        <div className="ent-minis">{FOTOS.map((f) => <Peca key={f.id} f={f} src={f.mini} {...acoes} />)}</div>
      ) : SALAS.map((s, i) => (
        <section key={s.nome} className="max-w-6xl mx-auto px-3 md:px-6 pt-14 md:pt-24">
          {SALAS.length > 1 && <div className="text-center mb-8 md:mb-14">
            <p className="gal-caps text-[#d4a54a]">Sala {ROMANOS[i] ?? i + 1}</p>
            <h3 className="gal-serif text-4xl md:text-5xl text-white mt-3">{s.nome}</h3>
            {s.frase && <p className="gal-serif italic text-lg text-zinc-400 mt-2">{s.frase}</p>}
            <button className="mt-4 text-[10px] uppercase tracking-[0.25em] text-zinc-500 hover:text-[#f0cf86] underline underline-offset-4"
              onClick={() => setMarcadas((m) => new Set([...m, ...s.fotos.map((f) => f.id)]))}>Selecionar esta sala</button>
          </div>}
          <div className="ent-parede">{s.fotos.map((f) => <Peca key={f.id} f={f} src={f.grande} {...acoes} />)}</div>
        </section>
      ))}

      <Prazos d={d} />

      <section className="text-center px-6 pt-8 pb-40 border-t border-white/5">
        <p className="gal-serif italic text-3xl md:text-5xl text-white mt-10">Foi uma honra fotografar você.</p>
        <p className="gal-caps text-[#d4a54a] mt-5">Mac Frois</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a className="ent-botao-linha" href={LINK_AVALIACAO_GOOGLE} target="_blank" rel="noreferrer"><Star size={14} /> Avaliar no Google</a>
          {aoQuadros
            ? <button className="ent-botao-linha" onClick={aoQuadros}><Frame size={14} /> Quero quadros ou álbum</button>
            : <a className="ent-botao-linha" href={WHATSAPP} target="_blank" rel="noreferrer"><MessageCircle size={14} /> Quero quadros ou álbum</a>}
        </div>
      </section>

      {(marcadas.size > 0 || andamento) && (
        <div className="ent-barra barra">
          {andamento ? (
            <div className="w-full max-w-md mx-auto text-center" role="status">
              <p className="inline-flex items-center gap-2 text-sm text-white"><Loader2 size={15} className="animate-spin" /> {andamento.texto}: {andamento.feitas} de {andamento.total}</p>
              <div className="barra-progresso mt-3"><i style={{ width: `${(andamento.feitas / andamento.total) * 100}%` }} /></div>
            </div>
          ) : (
            <>
              <p className="text-sm text-white"><b className="text-[#f0cf86]">{marcadas.size}</b> selecionada{marcadas.size > 1 ? 's' : ''}</p>
              <button className="ent-botao" onClick={() => baixarMarcadas()}><Download size={15} /> Baixar selecionadas</button>
              <button className="ent-icone" onClick={() => setMarcadas(new Set())} aria-label="Limpar seleção"><X size={17} /></button>
            </>
          )}
        </div>
      )}
      {aviso && <p className="ent-aviso" role="status">{aviso}</p>}

      {aberta != null && (
        <Ampliada fotos={FOTOS} indice={aberta} setIndice={setAberta} fechar={() => setAberta(null)}
          marcada={marcadas.has(FOTOS[aberta].id)} baixada={baixadas.has(FOTOS[aberta].id)}
          onMarcar={() => acoes.marcar(FOTOS[aberta].id)} onBaixar={() => acoes.baixar(FOTOS[aberta])} />
      )}
      {cinema && <Cinema fotos={FOTOS} fechar={() => setCinema(false)} />}
      {entrou && !marcadas.size && !andamento && extra}
    </main>
  );
};
