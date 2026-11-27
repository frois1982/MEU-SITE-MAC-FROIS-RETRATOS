import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, X, ChevronLeft, ChevronRight, Volume2, VolumeX, ArrowRight, Check, Star, MessageCircle, Copy } from 'lucide-react';
import { useParams } from 'react-router-dom';
import {
  FOTOS_DEMO, DADOS_DEMO, FotoGaleria, DadosGaleria, brl, precoPorFoto, proximaFaixa,
  QUADRO_TAMANHOS, QUADRO_ACABAMENTOS, MINI_QUADROS, ALBUM,
} from '../../data/galeria-demo';
import { LINK_AVALIACAO_GOOGLE } from '../../components/AvalieGoogle';
import QRCode from 'qrcode';
import { configPix, gerarPixCopiaECola, codigoPedido } from '../../lib/pix';
import { trilha } from './trilha';
import { Produtos, Carrinho } from './Produtos';
import './galeria.css';

type Etapa = 'abertura' | 'escolha' | 'produtos' | 'pedido' | 'confirmado';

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

const montarItens = (escolhidas: string[], carrinho: Carrinho): ItemPedido[] => {
  const itens: ItemPedido[] = [{ nome: `Pacote ${g.fotosContratadas} fotos`, detalhe: 'Já contratado', valor: 0 }];
  const extras = Math.max(0, escolhidas.length - g.fotosContratadas);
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

// Pix real: QR com o valor exato e o código do pedido, direto na conta Cora (chave em VITE_PIX_CHAVE).
const PixPagamento: React.FC<{ total: number; codigo: string }> = ({ total, codigo }) => {
  const cfg = configPix();
  const copiaECola = useMemo(() => (cfg ? gerarPixCopiaECola(cfg, total, codigo) : ''), [cfg?.chave, total, codigo]);
  const [svg, setSvg] = useState('');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    if (!copiaECola) return;
    QRCode.toString(copiaECola, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
      .then(setSvg).catch(() => setSvg(''));
  }, [copiaECola]);
  if (!cfg) return <p className="text-sm text-amber-500/90 text-center">Chave Pix não configurada (VITE_PIX_CHAVE).</p>;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(copiaECola); } catch {
      const t = document.createElement('textarea'); t.value = copiaECola; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setCopiado(true); setTimeout(() => setCopiado(false), 2500);
  };
  return (
    <div className="flex flex-col items-center text-center">
      <div className="w-52 h-52 bg-white p-2" aria-label={`QR Code Pix de ${brl(total)}`} dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="text-white text-lg mt-4 gal-serif">{brl(total)}</p>
      <p className="text-sm text-zinc-300 mt-2">Aponte a câmera do app do seu banco. O valor já vem preenchido.</p>
      <button onClick={copiar} className="mt-4 inline-flex items-center gap-2 border border-zinc-700 px-5 py-3 text-[10px] uppercase tracking-[0.25em] text-zinc-200 hover:border-[#d4a54a] hover:text-white">
        {copiado ? <Check size={12} /> : <Copy size={12} />} {copiado ? 'Código copiado' : 'Copiar código Pix'}
      </button>
      <p className="mt-3 text-[10px] text-zinc-600 tracking-[0.15em] uppercase">Pedido {codigo} · Mac Frois · Cora</p>
    </div>
  );
};

const Pedido: React.FC<{ itensLocais: ItemPedido[]; carrinho: Carrinho; onPago: (itens: ItemPedido[]) => void; voltar: () => void }> = ({ itensLocais, carrinho, onPago, voltar }) => {
  const [forma, setForma] = useState<'pix' | 'cartao'>('pix');
  // Na galeria real o pedido (itens, total e código do Pix) é montado pelo SERVIDOR; no demo, aqui mesmo.
  const [pedido, setPedido] = useState<{ codigo: string; itens: ItemPedido[]; total: number } | null>(null);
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
  const { itens, total, codigo } = pedido;
  const onPagoBtn = concluir;
  return (
    <section className="max-w-5xl mx-auto px-4 md:px-8 pt-28 pb-24">
      <div className="text-center mb-10 ab-surge">
        <p className="gal-caps text-[#d4a54a]">Finalizar</p>
        <h2 className="gal-serif text-4xl md:text-6xl text-white mt-4">Seu pedido</h2>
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
              <button onClick={onPagoBtn} disabled={enviando} className="mt-8 bg-white text-black px-8 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] hover:bg-[#f0cf86] disabled:opacity-50">Confirmar minha seleção</button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 mb-6">
                {(['pix', 'cartao'] as const).map((f) => (
                  <button key={f} onClick={() => setForma(f)} className={`cartao-prod py-3 text-[11px] uppercase tracking-[0.25em] ${forma === f ? 'ativo text-[#f0cf86]' : 'text-zinc-400'}`}>
                    {f === 'pix' ? 'Pix' : 'Cartão'}
                  </button>
                ))}
              </div>
              {forma === 'pix' ? (
                <>
                  <PixPagamento total={total} codigo={codigo} />
                  <button onClick={onPagoBtn} disabled={enviando} className="mt-8 w-full bg-white text-black px-8 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] hover:bg-[#f0cf86] disabled:opacity-50">Já fiz o Pix</button>
                  {falha && <p className="mt-3 text-xs text-red-400 text-center">{falha}</p>}
                  <p className="mt-3 text-[11px] text-zinc-500 text-center leading-relaxed">Assim que o pagamento cair, eu confirmo e começo o tratamento das suas fotos.</p>
                </>
              ) : (
                <div className="text-sm text-zinc-400 space-y-2 text-center py-6">
                  <p>Em até 10× de <span className="text-white">{brl(Math.ceil(total / 10))}</span> sem juros.</p>
                  <p className="text-xs text-zinc-600">Pagamento com cartão em breve. Por enquanto, use o Pix ou fale comigo no WhatsApp.</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};

const Confirmado: React.FC<{ capa: FotoGaleria; itens: ItemPedido[] }> = ({ capa, itens }) => {
  const temProduto = itens.some((i) => /Quadro|mini|Álbum/i.test(i.nome));
  const brilhos = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ left: `${(i * 37) % 100}%`, top: `${60 + ((i * 53) % 40)}%`, delay: `${(i * 0.37) % 4}s` })), []);
  return (
    <section className="relative min-h-[100svh] overflow-hidden">
      <div className="absolute inset-0 bg-cover opacity-25" style={{ backgroundImage: `url(${capa.grande})`, backgroundPosition: 'center 25%', filter: 'blur(2px)' }} />
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/80 to-black" />
      <div className="brilhos absolute inset-0 pointer-events-none">{brilhos.map((b, i) => <i key={i} style={{ left: b.left, top: b.top, animationDelay: b.delay }} />)}</div>
      <div className="relative max-w-3xl mx-auto px-6 pt-32 pb-24 text-center">
        <div className="selo mx-auto"><Check size={40} className="text-[#f0cf86]" /></div>
        <p className="gal-caps text-[#d4a54a] mt-8 ab-surge">{itens.some((i) => i.valor > 0) ? 'Pedido recebido' : 'Seleção confirmada'}</p>
        <h2 className="gal-serif italic text-5xl md:text-7xl text-white mt-4 ab-surge" style={{ animationDelay: '.3s' }}>Obrigado, {g.cliente}.</h2>
        <p className="mt-6 text-zinc-300 font-light leading-relaxed ab-surge" style={{ animationDelay: '.6s' }}>
          {itens.some((i) => i.valor > 0)
            ? 'Recebi a sua seleção. Assim que o Pix cair na minha conta, eu confirmo por aqui e começa a parte que eu mais gosto: o tratamento fino de cada imagem.'
            : 'Recebi a sua seleção. Agora começa a parte que eu mais gosto: o tratamento fino de cada imagem.'}
        </p>

        <ol className="mt-12 text-left border-l border-[#d4a54a]/40 pl-6 space-y-6 max-w-md mx-auto ab-surge" style={{ animationDelay: '.9s' }}>
          <li><p className="text-white text-sm">Tratamento fino das suas fotos</p><p className="text-zinc-500 text-xs mt-1">Até 7 dias úteis</p></li>
          <li><p className="text-white text-sm">Entrega em alta resolução</p><p className="text-zinc-500 text-xs mt-1">Você recebe o link por e-mail e WhatsApp</p></li>
          {temProduto && <li><p className="text-white text-sm">Produção dos impressos</p><p className="text-zinc-500 text-xs mt-1">Eu te aviso quando estiverem prontos para retirar ou entregar</p></li>}
        </ol>

        <div className="mt-16 border border-[#d4a54a]/30 bg-gradient-to-b from-zinc-900/70 to-black px-6 py-10 ab-surge" style={{ animationDelay: '1.2s' }}>
          <p className="gal-caps text-[#d4a54a]">Sua opinião importa</p>
          <p className="gal-serif text-2xl md:text-3xl text-white mt-3">Se a experiência foi especial, conte no Google.</p>
          <p className="text-sm text-zinc-400 mt-3 font-light">Leva menos de um minuto e ajuda outras pessoas a encontrar o estúdio.</p>
          <a href={LINK_AVALIACAO_GOOGLE} target="_blank" rel="noopener noreferrer"
            className="mt-8 inline-flex items-center gap-3 border border-[#d4a54a] px-8 py-4 text-[11px] font-semibold uppercase tracking-[0.3em] text-[#f0cf86] hover:bg-[#d4a54a] hover:text-black transition-colors">
            {[0, 1, 2, 3, 4].map((i) => <Star key={i} size={13} fill="currentColor" strokeWidth={0} />)} Avaliar no Google
          </a>
        </div>
        <a href="https://wa.me/5548996231894" target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.25em] text-zinc-400 hover:text-white">
          <MessageCircle size={14} /> Falar com o Mac
        </a>
      </div>
    </section>
  );
};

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
  if (g.bloqueada && etapa !== 'confirmado') {
    return <div className="gal"><Aviso titulo={`Seleção enviada, ${g.cliente}.`} texto="Recebi a sua escolha e já estou cuidando das suas fotos. Se quiser mudar alguma coisa, fale comigo pelo WhatsApp." /></div>;
  }

  const capa = FOTOS[0];
  if (!capa) return <div className="gal"><Aviso titulo="Galeria em preparação" texto="As fotos ainda estão sendo enviadas. Volte daqui a pouco." /></div>;
  const destaque = FOTOS.find((f) => f.id === escolhidas[0]) ?? capa;
  const fotosEscolhidas = escolhidas.map((id) => FOTOS.find((f) => f.id === id)!).filter(Boolean);
  const itensLocais = montarItens(escolhidas, carrinho);

  return (
    <div className="gal">
      {etapa === 'abertura' && <Abertura capa={capa} onFim={() => irPara('escolha')} />}
      {etapa !== 'abertura' && etapa !== 'confirmado' && <Topo etapa={etapa} irPara={irPara} />}
      {etapa === 'escolha' && <Escolha escolhidas={escolhidas} alternar={alternar} onContinuar={() => irPara('produtos')} />}
      {etapa === 'produtos' && (
        <Produtos destaque={destaque} escolhidas={fotosEscolhidas} todas={FOTOS} cliente={g.cliente} carrinho={carrinho} setCarrinho={setCarrinho} onContinuar={() => irPara('pedido')} />
      )}
      {etapa === 'pedido' && (
        <Pedido itensLocais={itensLocais} carrinho={carrinho} voltar={() => irPara('produtos')}
          onPago={(itens) => { setItensFinais(itens); trilha.climax(); irPara('confirmado'); }} />
      )}
      {etapa === 'confirmado' && <Confirmado capa={destaque} itens={itensFinais ?? itensLocais} />}
    </div>
  );
};

export default Galeria;
