import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, X, ChevronLeft, ChevronRight, Volume2, VolumeX, ArrowRight, Check, MessageCircle, Star } from 'lucide-react';
import { useParams } from 'react-router-dom';
import {
  FOTOS_DEMO, DADOS_DEMO, FotoGaleria, DadosGaleria, brl, precoPorFoto, proximaFaixa,
  QUADRO_TAMANHOS, QUADRO_ACABAMENTOS, MINI_QUADROS, ALBUM,
} from '../../data/galeria-demo';
import { codigoPedido, ehImpresso } from '../../lib/pedido';
import type { OpcaoCartao } from '../../lib/cartao';
import { PagamentoAsaas } from './PagamentoAsaas';
import { montarEntrega, type EntregaDaApi } from '../entrega/tipos';
import { Obrigado, ObrigadoImpressos } from './Obrigado';
import { Despedida } from './Despedida';
import { trilha } from './trilha';
import { Produtos, Carrinho } from './Produtos';
import './galeria.css';

// A exposição final só é baixada quando há fotos entregues.
const Exposicao = React.lazy(() => import('../entrega/Entrega').then((m) => ({ default: m.Exposicao })));
const Encerrada = React.lazy(() => import('../entrega/Entrega').then((m) => ({ default: m.Encerrada })));

type Etapa = 'abertura' | 'escolha' | 'produtos' | 'pedido' | 'despedida' | 'confirmado';

// Galeria aberta nesta tela (uma por vez). Definidas pelo componente principal antes de desenhar as etapas.
let g: DadosGaleria = DADOS_DEMO;
let FOTOS: FotoGaleria[] = FOTOS_DEMO;

const apiGaleria = async (acao: string, dados?: Record<string, unknown>) => {
  const r = await fetch(`/api/galeria?acao=${acao}${dados ? '' : `&slug=${encodeURIComponent(g.slug)}`}`, {
    method: dados ? 'POST' : 'GET',
    headers: dados ? { 'content-type': 'application/json' } : undefined,
    body: dados ? JSON.stringify({ slug: g.slug, ...dados }) : undefined,
    credentials: 'same-origin',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erro || `Erro ${r.status}`), { status: r.status, dados: j });
  return j;
};

const dataExtenso = (d?: string | null) =>
  !d ? '' : /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) : d;

/* ——— Botão de som ——— */
const BotaoSom: React.FC = () => {
  const [ligado, setLigado] = useState(trilha.ligada());
  useEffect(() => trilha.ouvir(setLigado), []);
  return (
    <button onClick={() => trilha.alternar()} aria-label={ligado ? 'Desligar trilha' : 'Ligar trilha'}
      className="w-10 h-10 grid place-items-center rounded-full border border-zinc-800 text-zinc-300 hover:text-[#f0cf86] hover:border-[#d4a54a] transition-colors">
      {ligado ? <Volume2 size={16} /> : <VolumeX size={16} />}
    </button>
  );
};

/* ——— Topo ——— */
const Topo: React.FC<{ etapa: Etapa; irPara: (e: Etapa) => void }> = ({ etapa, irPara }) => {
  const passos: { id: Etapa; nome: string }[] = [
    { id: 'escolha', nome: 'Escolher' }, { id: 'produtos', nome: 'Levar para casa' }, { id: 'pedido', nome: 'Finalizar' },
  ];
  const idx = passos.findIndex((p) => p.id === etapa);
  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-black/90 backdrop-blur-md border-b border-white/5">
      <div className="max-w-7xl mx-auto px-4 md:px-8 h-20 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-serif text-lg tracking-tight text-white leading-none">MAC <span className="text-[#d4a54a]">FROIS</span></p>
          <p className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase mt-1 truncate">{g.titulo}</p>
        </div>
        <nav className="hidden md:flex items-center gap-6" aria-label="Etapas">
          {passos.map((p, i) => (
            <button key={p.id} disabled={i > idx} onClick={() => irPara(p.id)}
              className={`gal-caps flex items-center gap-2 ${i === idx ? 'text-[#f0cf86]' : i < idx ? 'text-zinc-300 hover:text-white' : 'text-zinc-600'}`}>
              <span className={`w-5 h-5 rounded-full grid place-items-center text-[9px] tracking-normal border ${i <= idx ? 'border-[#d4a54a]' : 'border-zinc-700'}`}>{i < idx ? <Check size={10} /> : i + 1}</span>
              {p.nome}
            </button>
          ))}
        </nav>
        <BotaoSom />
      </div>
    </header>
  );
};

/* ——— 1. Abertura ——— */
const Abertura: React.FC<{ capa: FotoGaleria; onFim: () => void }> = ({ capa, onFim }) => {
  const [fase, setFase] = useState<'convite' | 'revelando' | 'saindo'>('convite');
  const entrar = (comSom: boolean) => {
    if (comSom) trilha.iniciar();
    setFase('revelando');
    setTimeout(() => setFase('saindo'), 6200);
    setTimeout(onFim, 7400);
  };
  return (
    <section className={`fixed inset-0 z-[90] bg-black overflow-hidden ${fase !== 'convite' ? 'ab-on' : ''} ${fase === 'saindo' ? 'ab-sai' : ''}`}>
      <div className="ab-foto" style={{ backgroundImage: `url(${capa.grande})` }} />
      <div className="ab-veu" />
      <div className="relative h-full flex flex-col items-center justify-center text-center px-6">
        {fase === 'convite' ? (
          <>
            <p className="gal-caps text-[#d4a54a] ab-surge">Mac Frois · Estúdio de Retratos</p>
            <div className="ab-linha mt-6" />
            <h1 className="gal-serif italic text-6xl md:text-8xl text-white mt-8 ab-surge" style={{ animationDelay: '.3s' }}>{g.cliente}</h1>
            <p className="mt-6 text-sm md:text-base text-zinc-300 font-light tracking-wide max-w-md ab-surge" style={{ animationDelay: '.7s' }}>
              Suas fotos estão prontas. Preparei este espaço para você escolher com calma as imagens que vão contar a sua história.
            </p>
            <div className="mt-12 flex flex-col items-center gap-4 ab-surge" style={{ animationDelay: '1.1s' }}>
              <button onClick={() => entrar(true)} className="group inline-flex items-center gap-3 border border-[#d4a54a] bg-[#d4a54a]/10 px-10 py-5 text-[11px] font-semibold uppercase tracking-[0.35em] text-[#f0cf86] hover:bg-[#d4a54a] hover:text-black transition-all duration-500">
                <Volume2 size={16} /> Entrar com trilha
              </button>
              <button onClick={() => entrar(false)} className="text-[10px] uppercase tracking-[0.3em] text-zinc-500 hover:text-zinc-300">Entrar em silêncio</button>
            </div>
          </>
        ) : (
          <>
            <p className="gal-caps text-[#d4a54a] ab-surge" style={{ animationDelay: '1.2s' }}>{dataExtenso(g.data)}</p>
            <h2 className="gal-serif text-4xl md:text-6xl text-white mt-6 max-w-3xl leading-tight ab-surge" style={{ animationDelay: '2s' }}>
              Cada imagem foi feita para mostrar quem você é.
            </h2>
            <button onClick={onFim} className="absolute bottom-10 text-[10px] uppercase tracking-[0.3em] text-zinc-500 hover:text-zinc-300 ab-surge" style={{ animationDelay: '3s' }}>Pular</button>
          </>
        )}
      </div>
    </section>
  );
};

/* ——— Visualizador em tela cheia ——— */
const Visualizador: React.FC<{
  fotos: FotoGaleria[]; indice: number; setIndice: (i: number) => void; fechar: () => void;
  escolhida: (id: string) => boolean; alternar: (id: string) => void;
}> = ({ fotos, indice, setIndice, fechar, escolhida, alternar }) => {
  const f = fotos[indice];
  const toque = useRef<number | null>(null);
  const ant = useCallback(() => setIndice((indice - 1 + fotos.length) % fotos.length), [indice, fotos.length, setIndice]);
  const prox = useCallback(() => setIndice((indice + 1) % fotos.length), [indice, fotos.length, setIndice]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') ant();
      else if (e.key === 'ArrowRight') prox();
      else if (e.key === 'Escape') fechar();
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); alternar(f.id); }
    };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [ant, prox, fechar, alternar, f.id]);
  const sel = escolhida(f.id);
  return (
    <div className="vis" role="dialog" aria-modal="true" aria-label="Foto ampliada"
      onTouchStart={(e) => { toque.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (toque.current == null) return; const d = e.changedTouches[0].clientX - toque.current; if (Math.abs(d) > 50) (d > 0 ? ant : prox)(); toque.current = null; }}>
      <div className="flex items-center justify-between px-4 md:px-8 h-16 shrink-0">
        <p className="gal-caps text-zinc-500">{indice + 1} / {fotos.length}</p>
        <button onClick={fechar} aria-label="Fechar" className="w-10 h-10 grid place-items-center text-zinc-300 hover:text-white"><X size={22} /></button>
      </div>
      <div className="flex-1 min-h-0 relative flex items-center justify-center px-2 md:px-20">
        <img key={f.id} src={f.grande} alt={f.alt} onDoubleClick={() => alternar(f.id)} />
        <button onClick={ant} aria-label="Foto anterior" className="hidden md:grid absolute left-4 w-12 h-12 place-items-center rounded-full border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-500"><ChevronLeft /></button>
        <button onClick={prox} aria-label="Próxima foto" className="hidden md:grid absolute right-4 w-12 h-12 place-items-center rounded-full border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-500"><ChevronRight /></button>
      </div>
      <div className="h-24 shrink-0 flex items-center justify-center gap-6">
        <button onClick={() => alternar(f.id)}
          className={`inline-flex items-center gap-3 px-8 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] transition-all duration-300 ${sel ? 'bg-[#d4a54a] text-black' : 'border border-zinc-600 text-white hover:border-[#d4a54a]'}`}>
          <Heart size={16} fill={sel ? 'currentColor' : 'none'} className={sel ? 'pulso' : ''} />
          {sel ? 'Escolhida' : 'Escolher esta'}
        </button>
      </div>
      <p className="hidden md:block text-center text-[10px] text-zinc-600 tracking-[0.2em] uppercase pb-4">← → navegar · espaço escolhe · esc fecha</p>
    </div>
  );
};

/* ——— 2. Escolha ——— */
const Escolha: React.FC<{ escolhidas: string[]; alternar: (id: string) => void; onContinuar: () => void }> = ({ escolhidas, alternar, onContinuar }) => {
  const [filtro, setFiltro] = useState<'todas' | 'escolhidas'>('todas');
  const [aberta, setAberta] = useState<number | null>(null);
  const [pulsando, setPulsando] = useState<string | null>(null);
  const lista = filtro === 'todas' ? FOTOS : FOTOS.filter((f) => escolhidas.includes(f.id));
  const total = escolhidas.length;
  const extras = Math.max(0, total - g.fotosContratadas);
  const preco = precoPorFoto(extras, g.faixas);
  const prox = proximaFaixa(extras, g.faixas);
  const faltam = Math.max(0, g.fotosContratadas - total);

  const clicarCoracao = (id: string) => { alternar(id); setPulsando(id); setTimeout(() => setPulsando(null), 450); };

  return (
    <section className="max-w-7xl mx-auto px-3 md:px-8 pt-28 pb-44">
      <div className="text-center mb-10 ab-surge">
        <p className="gal-caps text-[#d4a54a]">Sua sessão · {FOTOS.length} fotos</p>
        <h2 className="gal-serif text-4xl md:text-6xl text-white mt-4">Escolha as que são você.</h2>
        <p className="mt-4 text-sm text-zinc-400 font-light max-w-lg mx-auto leading-relaxed">
          Seu pacote inclui <strong className="text-white font-normal">{g.fotosContratadas} fotos</strong> com tratamento completo. Toque no coração para escolher, ou abra a foto para ver em tela cheia.
        </p>
        {g.prazo && <p className="mt-2 text-xs text-zinc-600">Prazo para escolher: até {dataExtenso(g.prazo)}</p>}
      </div>

      <div className="flex justify-center gap-2 mb-6">
        {(['todas', 'escolhidas'] as const).map((f) => (
          <button key={f} onClick={() => setFiltro(f)}
            className={`px-5 py-2 text-[10px] uppercase tracking-[0.25em] border ${filtro === f ? 'border-[#d4a54a] text-[#f0cf86]' : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}>
            {f === 'todas' ? `Todas (${FOTOS.length})` : `Escolhidas (${total})`}
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <p className="text-center text-zinc-500 py-20 text-sm">Você ainda não escolheu nenhuma foto.</p>
      ) : (
        <div className="esc-grade">
          {lista.map((f, i) => {
            const sel = escolhidas.includes(f.id);
            return (
              <figure key={f.id} className={`esc-item ${sel ? 'sel' : ''}`} style={{ animationDelay: `${Math.min(i, 12) * 70}ms` }}
                onClick={() => setAberta(FOTOS.findIndex((x) => x.id === f.id))}>
                <img src={f.mini} alt={f.alt} loading={i < 6 ? 'eager' : 'lazy'} />
                <button className={`esc-coracao ${pulsando === f.id ? 'pulso' : ''}`} aria-pressed={sel} aria-label={sel ? 'Remover da seleção' : 'Escolher foto'}
                  onClick={(e) => { e.stopPropagation(); clicarCoracao(f.id); }}>
                  <Heart size={17} fill={sel ? 'currentColor' : 'none'} />
                </button>
              </figure>
            );
          })}
        </div>
      )}

      {aberta !== null && (
        <Visualizador fotos={FOTOS} indice={aberta} setIndice={setAberta} fechar={() => setAberta(null)}
          escolhida={(id) => escolhidas.includes(id)} alternar={clicarCoracao} />
      )}

      {/* Barra de seleção com preço ao vivo */}
      <div className="fixed bottom-0 inset-x-0 z-40 barra">
        <div className="barra-progresso"><i style={{ width: `${Math.min(100, (total / g.fotosContratadas) * 100)}%` }} /></div>
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-4 flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-white text-sm">
              <span className="text-[#f0cf86] text-lg">{Math.min(total, g.fotosContratadas)}</span>
              <span className="text-zinc-500"> de {g.fotosContratadas} incluídas</span>
              {extras > 0 && <span className="text-zinc-300"> · <span className="text-[#f0cf86]">+{extras} extra{extras > 1 ? 's' : ''}</span> {brl(extras * preco)}</span>}
            </p>
            <p key={`${extras}-${faltam}`} className="text-[11px] text-zinc-500 mt-1 dica truncate">
              {faltam > 0
                ? `Escolha mais ${faltam} para completar o seu pacote.`
                : extras === 0
                  ? `Pacote completo. Gostou de mais alguma? Cada foto extra sai por ${brl(g.faixas[0].preco)}.`
                  : prox
                    ? `Mais ${prox.faltam} foto${prox.faltam > 1 ? 's' : ''} e cada extra sai por ${brl(prox.preco)} (hoje ${brl(preco)}).`
                    : `Você está no melhor preço: ${brl(preco)} por foto extra.`}
            </p>
          </div>
          <button onClick={onContinuar} disabled={faltam > 0}
            className="shrink-0 inline-flex items-center gap-2 bg-white text-black px-5 md:px-8 py-4 text-[10px] md:text-[11px] font-semibold uppercase tracking-[0.3em] hover:bg-[#f0cf86] transition-colors disabled:opacity-30 disabled:cursor-not-allowed">
            Continuar <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </section>
  );
};

/* ——— 3/4. Pedido e confirmação ——— */
type ItemPedido = { nome: string; detalhe: string; valor: number };

const montarItens = (escolhidas: string[], carrinho: Carrinho, somenteImpressos = false): ItemPedido[] => {
  const itens: ItemPedido[] = somenteImpressos ? [] : [{ nome: `Pacote ${g.fotosContratadas} fotos`, detalhe: 'Já contratado', valor: 0 }];
  const extras = somenteImpressos ? 0 : Math.max(0, escolhidas.length - g.fotosContratadas);
  if (extras) {
    const p = precoPorFoto(extras, g.faixas);
    itens.push({ nome: `${extras} foto${extras > 1 ? 's' : ''} extra${extras > 1 ? 's' : ''}`, detalhe: `${brl(p)} cada`, valor: extras * p });
  }
  if (carrinho.quadro) {
    const t = QUADRO_TAMANHOS.find((x) => x.id === carrinho.quadro!.tamanho)!;
    const a = QUADRO_ACABAMENTOS.find((x) => x.id === carrinho.quadro!.acabamento)!;
    itens.push({ nome: `Quadro ${t.nome}`, detalhe: `Moldura ${a.nome.toLowerCase()}`, valor: t.preco });
  }
  if (carrinho.mini) {
    const m = MINI_QUADROS.find((x) => x.id === carrinho.mini)!;
    itens.push({ nome: m.nome, detalhe: m.detalhe, valor: m.preco });
  }
  if (carrinho.album) itens.push({ nome: ALBUM.nome, detalhe: ALBUM.detalhe, valor: ALBUM.preco });
  return itens;
};

const Pedido: React.FC<{ itensLocais: ItemPedido[]; carrinho: Carrinho; onPago: (itens: ItemPedido[], aprovado?: boolean) => void; voltar: () => void; onFinalizar: (codigo: string, total: number) => void; impressos?: boolean }> = ({ itensLocais, carrinho, onPago, voltar, onFinalizar, impressos }) => {
  const [forma, setForma] = useState<'pix' | 'cartao'>('pix');
  const [cobrancaNaTela, setCobrancaNaTela] = useState(false); // com o QR ou o cartão abertos, some a escolha do alto
  // Na galeria real o pedido (itens, total e código do Pix) é montado pelo SERVIDOR; no demo, aqui mesmo.
  const [pedido, setPedido] = useState<{ codigo: string; itens: ItemPedido[]; total: number; cartao?: OpcaoCartao[] | null; asaas?: boolean } | null>(null);
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const pedidoFeito = useRef(false); // evita pedir duas vezes (o React de testes roda a abertura 2x)
  useEffect(() => {
    if (pedidoFeito.current) return;
    pedidoFeito.current = true;
    if (g.real) apiGaleria('pedido', { carrinho }).then((p) => setPedido({ ...p, total: Number(p.total) })).catch((e) => setFalha(e.message));
    else setPedido({ codigo: codigoPedido(g.cliente), itens: itensLocais, total: itensLocais.reduce((s, i) => s + i.valor, 0) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const concluir = async () => {
    if (!pedido) return;
    setEnviando(true);
    try { if (g.real) await apiGaleria('concluir', { codigo: pedido.codigo }); onPago(pedido.itens); }
    catch (e: any) { setFalha(e.message); setEnviando(false); }
  };
  if (!pedido) {
    return (
      <section className="max-w-xl mx-auto px-6 pt-40 text-center">
        {falha ? <><p className="text-zinc-300">{falha}</p><button onClick={voltar} className="mt-6 text-[10px] uppercase tracking-[0.3em] text-zinc-400 hover:text-white">← Voltar</button></>
          : <p className="gal-caps text-zinc-500">Preparando seu pedido…</p>}
      </section>
    );
  }
  const { itens, total, codigo, cartao, asaas } = pedido;
  return (
    <section className="max-w-5xl mx-auto px-4 md:px-8 pt-28 pb-24">
      <div className="text-center mb-10 ab-surge">
        <p className="gal-caps text-[#d4a54a]">Finalizar</p>
        <h2 className="gal-serif text-4xl md:text-6xl text-white mt-4">{impressos ? 'Seus quadros e álbum' : 'Seu pedido'}</h2>
      </div>
      <div className="grid md:grid-cols-2 gap-8">
        <div className="border border-zinc-800 p-6 md:p-8">
          <ul className="divide-y divide-zinc-900">
            {itens.map((i) => (
              <li key={i.nome} className="py-4 flex justify-between gap-4">
                <span><span className="block text-white text-sm">{i.nome}</span><span className="block text-zinc-500 text-xs mt-1">{i.detalhe}</span></span>
                <span className="text-sm text-zinc-300 whitespace-nowrap">{i.valor ? brl(i.valor) : 'Incluído'}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-zinc-700 mt-2 pt-5 flex justify-between items-baseline">
            <span className="gal-caps text-zinc-400">Total</span>
            <span className="text-3xl text-[#f0cf86] gal-serif">{brl(total)}</span>
          </div>
          <button onClick={voltar} className="mt-6 text-[10px] uppercase tracking-[0.3em] text-zinc-500 hover:text-zinc-300">← Ajustar escolhas</button>
        </div>
        <div className="border border-zinc-800 p-6 md:p-8">
          {total === 0 ? (
            <div className="text-center py-6">
              <p className="text-zinc-300 text-sm">Suas fotos estão dentro do pacote. Nada a pagar.</p>
              <button onClick={concluir} disabled={enviando} className="mt-8 bg-white text-black px-8 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] hover:bg-[#f0cf86] disabled:opacity-50">Confirmar minha seleção</button>
              {falha && <p className="mt-3 text-xs text-red-400">{falha}</p>}
            </div>
          ) : (
            <>
              {!!cartao?.length && !cobrancaNaTela && <div className="grid grid-cols-2 gap-2 mb-6">
                {(['pix', 'cartao'] as const).map((f) => (
                  <button key={f} onClick={() => setForma(f)} className={`cartao-prod py-3 text-[11px] uppercase tracking-[0.25em] ${forma === f ? 'ativo text-[#f0cf86]' : 'text-zinc-400'}`}>
                    {f === 'pix' ? 'Pix' : 'Cartão'}
                  </button>
                ))}
              </div>}
              {asaas ? (
                <PagamentoAsaas forma={cartao?.length ? forma : 'pix'} opcoes={cartao ?? []} total={total} codigo={codigo}
                  api={apiGaleria} onPago={() => onPago(itens, true)} onTelaAberta={setCobrancaNaTela}
                  onTrocar={cartao?.length ? () => setForma((f) => (f === 'pix' ? 'cartao' : 'pix')) : undefined} />
              ) : g.real ? (
                <div className="text-center py-6">
                  <p className="text-zinc-300 text-sm leading-relaxed">O pagamento pelo site está indisponível no momento. Sua seleção está salva: fale comigo agora ou clique em Finalizar, que eu entro em contato.</p>
                  <a href={`https://wa.me/5548996231894?text=${encodeURIComponent(`Olá, Mac! Quero pagar o pedido ${codigo}.`)}`} target="_blank" rel="noopener noreferrer"
                    className="mt-8 inline-flex items-center gap-2 bg-white text-black px-8 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] hover:bg-[#f0cf86]"><MessageCircle size={14} /> Falar com o Mac</a>
                  {!impressos && <button onClick={() => onFinalizar(codigo, total)}
                    className="mt-4 mx-auto block border border-zinc-700 px-10 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] text-zinc-200 hover:border-[#d4a54a] hover:text-[#f0cf86]">Finalizar</button>}
                </div>
              ) : (
                <div className="text-center py-6">
                  <p className="gal-caps text-[#d4a54a]">Demonstração</p>
                  <p className="mt-4 text-zinc-300 text-sm leading-relaxed">Na galeria do cliente, aqui aparece o pagamento por Pix ou cartão. Nesta demonstração nada é cobrado.</p>
                  <button onClick={() => onPago(itens, true)} className="mt-8 border border-zinc-700 px-5 py-3 text-[10px] uppercase tracking-[0.25em] text-zinc-200 hover:border-[#d4a54a]">Ver a tela final</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};

/* ——— Quadros e álbum depois da entrega ——— */
const SeletorFotos: React.FC<{ fotos: FotoGaleria[]; marcadas: string[]; quadro: string; alternar: (id: string) => void; usarNoQuadro: (id: string) => void }> = ({ fotos, marcadas, quadro, alternar, usarNoQuadro }) => (
  <div className="mb-8 border border-zinc-800 p-4 md:p-5">
    <p className="gal-caps text-[#d4a54a]">Suas fotos nas peças</p>
    <p className="text-xs text-zinc-400 mt-2 leading-relaxed">Toque nas fotos que quer nos mini-quadros e no álbum. A estrela escolhe a foto do quadro. A prévia acima muda na hora.</p>
    <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
      {fotos.map((f) => {
        const on = marcadas.includes(f.id);
        return (
          <div key={f.id} className="relative shrink-0">
            <button onClick={() => alternar(f.id)} aria-pressed={on} aria-label={on ? 'Tirar das peças' : 'Usar nas peças'}
              className={`block w-[72px] h-24 overflow-hidden border-2 ${on ? 'border-[#d4a54a]' : 'border-transparent opacity-60 hover:opacity-100'}`}>
              <img src={f.mini} alt="" className="w-full h-full object-cover" loading="lazy" draggable={false} />
            </button>
            {on && (
              <button onClick={() => usarNoQuadro(f.id)} aria-label="Usar esta foto no quadro" title="Foto do quadro"
                className={`absolute bottom-1 right-1 w-6 h-6 grid place-items-center rounded-full ${quadro === f.id ? 'bg-[#d4a54a] text-black' : 'bg-black/70 text-zinc-300'}`}>
                <Star size={12} fill={quadro === f.id ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  </div>
);

/* ——— Página ——— */
/* ——— Tela de senha (galeria protegida) ——— */
const TelaSenha: React.FC<{ cliente: string; onOk: () => void }> = ({ cliente, onOk }) => {
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState('');
  return (
    <section className="min-h-[100svh] grid place-items-center px-6 text-center">
      <form className="w-full max-w-sm" onSubmit={async (e) => {
        e.preventDefault(); setMsg('');
        try { await apiGaleria('senha', { senha }); onOk(); } catch (err: any) { setMsg(err.message); }
      }}>
        <p className="gal-caps text-[#d4a54a]">Mac Frois · Estúdio de Retratos</p>
        <h1 className="gal-serif italic text-5xl text-white mt-6">{cliente}</h1>
        <p className="text-sm text-zinc-400 mt-4">Esta galeria é protegida. Digite a senha que você recebeu.</p>
        <input type="password" autoFocus value={senha} onChange={(e) => setSenha(e.target.value)}
          className="mt-8 w-full bg-transparent border border-zinc-700 px-4 py-3 text-center text-white focus:outline-none focus:border-[#d4a54a]" />
        {msg && <p className="text-sm text-red-400 mt-3">{msg}</p>}
        <button className="mt-4 w-full border border-[#d4a54a] px-8 py-4 text-[11px] uppercase tracking-[0.3em] text-[#f0cf86] hover:bg-[#d4a54a] hover:text-black">Entrar</button>
      </form>
    </section>
  );
};

const Aviso: React.FC<{ titulo: string; texto: string }> = ({ titulo, texto }) => (
  <section className="min-h-[100svh] grid place-items-center px-6 text-center">
    <div className="max-w-md">
      <p className="gal-caps text-[#d4a54a]">Mac Frois · Estúdio de Retratos</p>
      <h1 className="gal-serif text-4xl text-white mt-6">{titulo}</h1>
      <p className="text-sm text-zinc-400 mt-4 leading-relaxed">{texto}</p>
      <a href="https://wa.me/5548996231894" target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.25em] text-zinc-300 hover:text-white"><MessageCircle size={14} /> Falar com o Mac</a>
    </div>
  </section>
);

/* ——— Página ——— */
export const Galeria: React.FC = () => {
  const { slug = 'demo' } = useParams();
  const [estado, setEstado] = useState<'carregando' | 'pronta' | 'senha' | 'nao_encontrada' | 'erro'>(slug === 'demo' ? 'pronta' : 'carregando');
  const [clienteSenha, setClienteSenha] = useState('');
  const [etapa, setEtapa] = useState<Etapa>('abertura');
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [carrinho, setCarrinho] = useState<Carrinho>({});
  const [itensFinais, setItensFinais] = useState<ItemPedido[] | null>(null);
  const [aprovado, setAprovado] = useState(false);
  const [pendente, setPendente] = useState({ codigo: '', total: 0 });
  const [entrega, setEntrega] = useState<EntregaDaApi | { encerrada: true } | null>(null);
  // Quadros e álbum comprados depois da entrega (só enquanto o download está aberto).
  const [loja, setLoja] = useState<null | 'produtos' | 'pedido' | 'confirmado'>(null);
  const [lojaFotos, setLojaFotos] = useState<string[] | null>(null);
  const [lojaQuadro, setLojaQuadro] = useState<string | null>(null);
  const [lojaAprovado, setLojaAprovado] = useState(false);

  const carregar = useCallback(async () => {
    if (slug === 'demo') { g = DADOS_DEMO; FOTOS = FOTOS_DEMO; setEstado('pronta'); return; }
    g = { ...DADOS_DEMO, slug, real: true };
    try {
      const j = await apiGaleria('carregar');
      g = { ...j.galeria, real: true };
      FOTOS = j.fotos.map((f: any) => ({ id: f.id, arquivo: f.arquivo, alt: `Retrato de ${j.galeria.cliente}`, grande: f.grande, mini: f.mini }));
      // A capa escolhida no painel abre a experiência.
      const capa = FOTOS.findIndex((f) => f.id === j.galeria.capa);
      if (capa > 0) FOTOS = [FOTOS[capa], ...FOTOS.slice(0, capa), ...FOTOS.slice(capa + 1)];
      setEscolhidas(j.selecionadas);
      setEntrega(j.entrega ?? null);
      setEstado('pronta');
    } catch (e: any) {
      // Link mágico (vindo do e-mail ou do WhatsApp): ...?acesso=SENHA entra direto, sem digitar.
      const url = new URL(window.location.href);
      const acesso = url.searchParams.get('acesso');
      if (e.status === 401 && e.dados?.precisaSenha && acesso) {
        url.searchParams.delete('acesso');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash); // a senha não fica no endereço
        try { await apiGaleria('senha', { senha: acesso }); return carregar(); } catch { /* senha antiga: pede para digitar */ }
      }
      if (e.status === 401 && e.dados?.precisaSenha) { setClienteSenha(e.dados.cliente || ''); setEstado('senha'); }
      else setEstado(e.status === 404 ? 'nao_encontrada' : 'erro');
    }
  }, [slug]);

  useEffect(() => { carregar(); }, [carregar]);

  useEffect(() => {
    if (estado === 'pronta') document.title = `${g.cliente} · Galeria · Mac Frois`;
  }, [estado]);

  useEffect(() => {
    let robots = document.querySelector('meta[name="robots"]');
    const anterior = robots?.getAttribute('content') ?? null;
    if (!robots) { robots = document.createElement('meta'); robots.setAttribute('name', 'robots'); document.head.appendChild(robots); }
    robots.setAttribute('content', 'noindex, nofollow');
    return () => { trilha.parar(); if (anterior) robots!.setAttribute('content', anterior); };
  }, []);

  const irPara = (e: Etapa) => { setEtapa(e); window.scrollTo({ top: 0 }); };

  // A escolha aparece na hora; na galeria real é salva no servidor (se falhar, desfaz e avisa).
  const alternar = useCallback((id: string) => {
    setEscolhidas((s) => {
      const marcada = !s.includes(id);
      if (g.real) {
        apiGaleria('selecionar', { foto_id: id, marcada }).catch((e) => {
          setEscolhidas((atual) => (marcada ? atual.filter((x) => x !== id) : [...atual, id]));
          alert(e.message || 'Não foi possível salvar sua escolha. Verifique a internet e tente de novo.');
        });
      }
      return marcada ? [...s, id] : s.filter((x) => x !== id);
    });
  }, []);

  if (estado === 'carregando') return <div className="gal grid place-items-center"><p className="gal-caps text-zinc-600">Preparando sua galeria…</p></div>;
  if (estado === 'senha') return <div className="gal"><TelaSenha cliente={clienteSenha} onOk={() => { setEstado('carregando'); carregar(); }} /></div>;
  if (estado === 'nao_encontrada') return <div className="gal"><Aviso titulo="Galeria não encontrada" texto="Confira se o link está completo. Se ele veio de uma mensagem, tente abrir de novo ou fale comigo." /></div>;
  if (estado === 'erro') return <div className="gal"><Aviso titulo="Não foi possível abrir" texto="Houve uma falha de conexão. Atualize a página em alguns instantes." /></div>;
  const capa = FOTOS[0];
  // Fotos tratadas entregues: o mesmo link do cliente vira a exposição (ou o aviso de encerrada).
  if (entrega && !entrega.encerrada && entrega.fotos.length && loja) {
    const fl: FotoGaleria[] = entrega.fotos.map((f) => ({ id: f.id, arquivo: f.nome, alt: `Retrato de ${g.cliente}`, grande: f.grande, mini: f.mini }));
    const marcadas = lojaFotos ?? fl.slice(0, 6).map((f) => f.id);
    const escolhidasLoja = marcadas.map((id) => fl.find((f) => f.id === id)!).filter(Boolean);
    const destaqueLoja = fl.find((f) => f.id === lojaQuadro) ?? escolhidasLoja[0] ?? fl[0];
    const ate = new Date(entrega.ate).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
    const itensLoja = montarItens([], carrinho, true);
    const irLoja = (e: 'produtos' | 'pedido' | 'confirmado') => { setLoja(e); window.scrollTo({ top: 0 }); };
    return (
      <div className="gal">
        {loja !== 'confirmado' && (
          <>
            <header className="fixed top-0 inset-x-0 z-50 bg-black/90 backdrop-blur-md border-b border-white/5">
              <div className="max-w-7xl mx-auto px-4 md:px-8 h-20 flex items-center justify-between gap-4">
                <button onClick={() => (loja === 'pedido' ? irLoja('produtos') : setLoja(null))} className="gal-caps text-zinc-300 hover:text-white whitespace-nowrap">
                  ← {loja === 'pedido' ? 'Voltar' : 'Minhas fotos'}
                </button>
                <p className="font-serif text-lg tracking-tight text-white leading-none">MAC <span className="text-[#d4a54a]">FROIS</span></p>
                <BotaoSom />
              </div>
            </header>
            <p className="fixed top-20 inset-x-0 z-40 bg-[#17140f] border-b border-[#d4a54a]/40 text-center text-[11px] leading-snug text-[#f0cf86] px-4 py-1.5">
              Seu download das fotos fica aberto até {ate}. Pode comprar agora e voltar para baixar.
            </p>
          </>
        )}
        {loja === 'produtos' && (
          <Produtos modoLoja destaque={destaqueLoja} escolhidas={escolhidasLoja} todas={fl} cliente={g.cliente} carrinho={carrinho} setCarrinho={setCarrinho}
            onContinuar={() => irLoja('pedido')}
            seletor={<SeletorFotos fotos={fl} marcadas={marcadas} quadro={destaqueLoja.id}
              alternar={(id) => setLojaFotos(marcadas.includes(id) ? marcadas.filter((x) => x !== id) : [...marcadas, id])}
              usarNoQuadro={(id) => setLojaQuadro(id)} />} />
        )}
        {loja === 'pedido' && (
          <Pedido impressos itensLocais={itensLoja} carrinho={carrinho} voltar={() => irLoja('produtos')} onFinalizar={() => irLoja('confirmado')}
            onPago={(itens, pagoAprovado) => { setLojaAprovado(!!pagoAprovado); setItensFinais(itens); trilha.climax(); irLoja('confirmado'); }} />
        )}
        {loja === 'confirmado' && (
          <ObrigadoImpressos cliente={g.cliente} foto={destaqueLoja} itens={(itensFinais ?? itensLoja).filter((i) => ehImpresso(i.nome))} ate={entrega.ate} aprovado={lojaAprovado}
            aoVoltar={() => { setCarrinho({}); setItensFinais(null); setLoja(null); window.scrollTo({ top: 0 }); }} />
        )}
      </div>
    );
  }
  if (entrega) {
    return (
      <React.Suspense fallback={<div className="gal grid place-items-center"><p className="gal-caps text-zinc-600">Preparando a sua exposição…</p></div>}>
        {entrega.encerrada || !entrega.fotos.length
          ? <main className="gal ent"><Encerrada fundo={capa?.grande} /></main>
          : <Exposicao d={montarEntrega(entrega, g.cliente, g.titulo)} aoQuadros={g.real ? () => { setLoja('produtos'); window.scrollTo({ top: 0 }); } : undefined}
              aoBaixar={(arquivos) => { fetch('/api/galeria?acao=baixou', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug: g.slug, arquivos }) }).catch(() => {}); }} />}
      </React.Suspense>
    );
  }
  // Quem reabre o link depois de enviar a seleção vê a mesma tela de obrigado, com a foto.
  if (g.bloqueada && etapa !== 'confirmado') {
    return (
      <div className="gal">
        {capa
          ? <Obrigado cliente={g.cliente} foto={capa} dias={g.entregaDias ?? 15} temImpressos={!!g.impressos} entregue={g.status === 'entregue'} />
          : <Aviso titulo={`Seleção enviada, ${g.cliente}.`} texto="Recebi a sua escolha e já estou cuidando das suas fotos." />}
      </div>
    );
  }
  if (!capa) return <div className="gal"><Aviso titulo="Galeria em preparação" texto="As fotos ainda estão sendo enviadas. Volte daqui a pouco." /></div>;
  const destaque = FOTOS.find((f) => f.id === escolhidas[0]) ?? capa;
  const fotosEscolhidas = escolhidas.map((id) => FOTOS.find((f) => f.id === id)!).filter(Boolean);
  const itensLocais = montarItens(escolhidas, carrinho);

  return (
    <div className="gal">
      {etapa === 'abertura' && <Abertura capa={capa} onFim={() => irPara('escolha')} />}
      {etapa !== 'abertura' && etapa !== 'despedida' && etapa !== 'confirmado' && <Topo etapa={etapa} irPara={irPara} />}
      {etapa === 'escolha' && <Escolha escolhidas={escolhidas} alternar={alternar} onContinuar={() => irPara('produtos')} />}
      {etapa === 'produtos' && (
        <Produtos destaque={destaque} escolhidas={fotosEscolhidas} todas={FOTOS} cliente={g.cliente} carrinho={carrinho} setCarrinho={setCarrinho} onContinuar={() => irPara('pedido')} />
      )}
      {etapa === 'pedido' && (
        <Pedido itensLocais={itensLocais} carrinho={carrinho} voltar={() => irPara('produtos')}
          onFinalizar={(codigo, total) => { setPendente({ codigo, total }); trilha.climax(); irPara('despedida'); }}
          onPago={(itens, pagoAprovado) => { setAprovado(!!pagoAprovado); setItensFinais(itens); trilha.climax(); irPara('confirmado'); }} />
      )}
      {etapa === 'despedida' && (
        <Despedida cliente={g.cliente} foto={destaque} codigo={pendente.codigo} total={brl(pendente.total)} onVoltar={() => irPara('pedido')} />
      )}
      {etapa === 'confirmado' && (
        <Obrigado cliente={g.cliente} foto={capa} dias={g.entregaDias ?? 15} aprovado={aprovado}
          temImpressos={(itensFinais ?? itensLocais).some((i) => ehImpresso(i.nome))} />
      )}
    </div>
  );
};

export default Galeria;
