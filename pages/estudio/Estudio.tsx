// Painel do Mac: entrar, criar galerias, enviar as prévias da pré-curadoria, acompanhar seleções e pedidos.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Loader2, LogOut, Plus, Search, Trash2, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { api, botao, botaoLinha, campo, linkEstavel, linkWhats } from './comum';
import { Cabecalho, Cartoes, FundoVivo, Mini, simples } from './Painel';
import { criarFogo, Fogo } from './fogo';
import { Acao, LinkAcao } from './Acao';
import { Clientes } from './Clientes';
import { Entregas } from './Entregas';
import { MenuGaleria } from './MenuGaleria';
import { EditarPrazo, AtalhosPrazo, PrazoEntrega } from './Prazo';
import { RegistrarEscolha } from './RegistrarEscolha';
import { Enviada } from './Enviada';
import { Selecionadas, TodasAsFotos } from './Fotos';
import { PuxarDaEscolha, SepararEscolhidas } from './FotosDrive';
import './estudio.css';

const brl = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = (d?: string | null) => (d ? new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR') : '—');
const STATUS: Record<string, [string, string]> = {
  rascunho: ['Rascunho', 'text-zinc-400 border-zinc-700'],
  enviada: ['Enviada · com o cliente', 'text-sky-300 border-sky-800'],
  falta_pagar: ['Escolheu · falta pagar', 'text-amber-300 border-amber-700'],
  selecao_finalizada: ['✓ Selecionado', 'text-black bg-[#f0cf86] border-[#f0cf86] font-semibold'],
  entregue: ['Entregue', 'text-emerald-300 border-emerald-800'],
  arquivada: ['Arquivada', 'text-zinc-500 border-zinc-800'],
};
const Selo: React.FC<{ s: string }> = ({ s }) => {
  const [t, c] = STATUS[s] ?? [s, 'text-zinc-400 border-zinc-700'];
  return <span className={`inline-block border px-2 py-0.5 text-[10px] uppercase tracking-[0.15em] ${c}`}>{t}</span>;
};
/* Brasas da tela de entrada: nascem quentes embaixo, sobem balançando com o ar, piscam e esfriam até sumir. */
const FAISCAS = Array.from({ length: 76 }, (_, i) => {
  const r = (n: number) => ((i * n) % 97) / 97;   // números fixos espalhados: sem sorteio, o desenho não muda a cada render
  // as pares sobem do pé da tela (lado esquerdo e meio); as ímpares nascem atrás do ombro direito, na altura do terno
  const direita = i % 2 === 1;
  const extremo = i % 4 === 3;                     // metade das da direita fica na faixa final da tela
  const base = direita ? 26 + r(61) * 18 : 0;      // % de baixo onde a brasa nasce
  const subida = 112 - base;                        // quanto ela sobe (em % da altura da tela)
  const dur = (22 + r(71) * 24) * (subida / 112);   // mesma velocidade, qualquer que seja o ponto de partida
  return { left: `${direita ? extremo ? 85 + (i * 7 + r(17) * 5) % 14 : 58 + (i * 13 + r(17) * 9) % 26 : (i * 23 + r(13) * 17) % 58}%`, ...(direita ? { bottom: `${base.toFixed(1)}%` } : {}),
    '--tam': `${(2.4 + r(31) * r(31) * 5).toFixed(1)}px`, '--forca': (0.45 + r(53) * 0.55).toFixed(2),
    '--dur': `${dur.toFixed(1)}s`, '--alt': `-${subida.toFixed(0)}svh`, '--vai': `${((r(89) - 0.35) * 120).toFixed(0)}px`, '--bal': `${(14 + r(37) * 34).toFixed(0)}px`,
    '--balt': `${(4.5 + r(19) * 5).toFixed(1)}s`, '--pisca': `${(0.7 + r(43) * 1).toFixed(2)}s`, animationDelay: `-${(r(7) * dur).toFixed(1)}s` } as React.CSSProperties;
});

/* ——— Entrar ——— */
const Entrar: React.FC<{ onOk: () => void }> = ({ onOk }) => {
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState('');
  const [indo, setIndo] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  // Som de fogueira tranquila: liga no primeiro toque ou tecla (o navegador não deixa tocar antes) e tem botão para silenciar.
  const fogo = useRef<Fogo | null>(null);
  const [tocando, setTocando] = useState(false);
  const preferencia = () => { try { return localStorage.getItem('estudio-som') !== 'mudo'; } catch { return true; } };
  const guardar = (ligado: boolean) => { try { localStorage.setItem('estudio-som', ligado ? 'ligado' : 'mudo'); } catch { /* sem storage */ } };
  useEffect(() => {
    const f = criarFogo();
    fogo.current = f;
    if (!f) return;
    const primeiro = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-som]') || !preferencia()) return;
      f.ligar().then(() => { setTocando(f.tocando()); if (f.tocando()) tirar(); }).catch(() => {});
    };
    const eventos = ['pointerdown', 'keydown', 'touchstart'] as const;
    const tirar = () => eventos.forEach((n) => window.removeEventListener(n, primeiro));
    eventos.forEach((n) => window.addEventListener(n, primeiro));
    return () => { tirar(); f.fechar(); fogo.current = null; };
  }, []);
  const alternarSom = async () => {
    const f = fogo.current;
    if (!f) return;
    if (tocando) { f.desligar(); guardar(false); setTocando(false); }
    else { try { await f.ligar(); guardar(true); setTocando(f.tocando()); } catch { /* o navegador recusou */ } }
  };
  // Sopro: ao passar o mouse (ou o dedo), as brasas perto dele são empurradas para o lado em que ele vai e depois voltam devagar.
  useEffect(() => {
    const el = raiz.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const brasas = Array.from(el.querySelectorAll('.entrar-faiscas i')) as HTMLElement[];
    const desvio = brasas.map(() => ({ x: 0, y: 0 }));
    let raf = 0, mx = 0, my = 0, ultimo = 0, vx = 0, vy = 0;
    const limite = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    const passo = () => {
      raf = 0;
      const soprando = performance.now() - ultimo < 150;
      let energia = 0;
      brasas.forEach((b, i) => {
        const o = desvio[i];
        if (soprando) {
          const r = b.getBoundingClientRect();
          const p = Math.max(0, 1 - Math.hypot(r.left - mx, r.top - my) / 300);
          const f = p * p * (0.55 + (i % 5) * 0.14);   // cada brasa é mais ou menos leve
          o.x += vx * f * 0.8; o.y += vy * f * 0.8;
        }
        o.x = limite(o.x * 0.985, 180); o.y = limite(o.y * 0.985, 180);   // volta devagar
        b.style.translate = `${o.x.toFixed(1)}px ${o.y.toFixed(1)}px`;
        energia += Math.abs(o.x) + Math.abs(o.y);
      });
      vx *= 0.82; vy *= 0.82;
      if (soprando || energia > 1) raf = requestAnimationFrame(passo);
    };
    const mover = (e: PointerEvent) => {
      mx = e.clientX; my = e.clientY; ultimo = performance.now();
      vx = limite(vx + e.movementX * 0.35, 30); vy = limite(vy + e.movementY * 0.35, 30);
      if (!raf) raf = requestAnimationFrame(passo);
    };
    window.addEventListener('pointermove', mover, { passive: true });
    return () => { window.removeEventListener('pointermove', mover); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div ref={raiz} className="relative min-h-[100svh] overflow-hidden bg-black">
      {/* Retrato em tela cheia: à direita no computador, ao fundo no celular */}
      <div className="absolute inset-y-0 right-0 w-full md:w-[68%] bg-cover" style={{ backgroundImage: 'url(/sobre/mac-frois-1080.webp)', backgroundPosition: '50% 20%' }} aria-hidden="true" />
      {/* As brasas ficam ENTRE o fundo e uma cópia recortada do retrato: assim elas parecem sair de trás dele e nunca passam no rosto */}
      {/* Ordem das camadas: retrato, degradê escuro, brasas (por cima do degradê, para brilharem), retrato recortado (com o mesmo degradê dentro, para combinar) */}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/20 md:bg-gradient-to-r md:from-black md:from-30% md:via-black/60 md:via-50% md:to-transparent" />
      <div className="entrar-faiscas" aria-hidden="true">{FAISCAS.map((s, i) => <i key={i} style={s}><b /></i>)}</div>
      <div className="entrar-recorte absolute inset-y-0 right-0 w-full md:w-[68%] bg-cover" style={{ backgroundImage: 'url(/sobre/mac-frois-1080.webp)', backgroundPosition: '50% 20%' }} aria-hidden="true">
        {/* a tela inteira, ancorada à direita: no computador a caixa do retrato tem 68% da largura, então o degradê mede 147% dela */}
        <div className="absolute inset-y-0 right-0 w-full md:w-[147.06%] bg-gradient-to-t from-black via-black/70 to-black/20 md:bg-gradient-to-r md:from-black md:from-30% md:via-black/60 md:via-50% md:to-transparent" />
      </div>
      <button type="button" data-som onClick={alternarSom} className="absolute top-4 right-4 z-10 inline-flex items-center gap-2 border border-zinc-800 bg-black/50 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-zinc-400 backdrop-blur hover:text-white hover:border-[#d4a54a]" aria-label={tocando ? 'Silenciar o som da brasa' : 'Ligar o som da brasa'}>
        {tocando ? <Volume2 size={14} /> : <VolumeX size={14} />} <span className="hidden sm:inline">{tocando ? 'Som ligado' : 'Ligar som'}</span>
      </button>
      <div className="relative min-h-[100svh] max-w-6xl mx-auto px-6 md:px-8 flex items-end md:items-center pb-14 md:pb-0">
        <form className="w-full max-w-sm mx-auto md:mx-0" onSubmit={async (e) => {
          e.preventDefault(); setIndo(true); setMsg('');
          try { await api('entrar', { senha }); onOk(); } catch (err: any) { setMsg(err.message); } finally { setIndo(false); }
        }}>
          <p className="font-serif text-5xl md:text-6xl text-white leading-none">MAC <span className="text-[#d4a54a]">FROIS</span></p>
          <p className="text-[10px] uppercase tracking-[0.45em] text-zinc-400 mt-4">Estúdio de Retratos</p>
          <div className="w-12 h-px bg-[#d4a54a] mt-8" />
          <p className="font-serif italic text-xl text-zinc-200 mt-6">Galerias e clientes</p>
          <input type="password" autoFocus autoComplete="current-password" className={`${campo} mt-8 !bg-black/60 backdrop-blur`} placeholder="Senha do painel" aria-label="Senha do painel" value={senha} onChange={(e) => setSenha(e.target.value)} />
          {msg && <p className="text-sm text-red-400 mt-3">{msg}</p>}
          <button className={`${botao} w-full mt-4`} disabled={indo || !senha}>{indo ? <Loader2 size={14} className="animate-spin" /> : null} Entrar</button>
        </form>
      </div>
    </div>
  );
};

/** Carrega ao abrir, de tempos em tempos e quando o Mac volta para a aba: o aviso de seleção aparece sozinho. */
const useAtualizar = (carregar: () => unknown, cada = 30_000) => {
  useEffect(() => {
    carregar();
    const talvez = () => { if (document.visibilityState === 'visible') carregar(); };
    const relogio = window.setInterval(talvez, cada);
    document.addEventListener('visibilitychange', talvez);
    return () => { window.clearInterval(relogio); document.removeEventListener('visibilitychange', talvez); };
  }, [carregar, cada]);
};

/* ——— Lista de galerias + criar ——— */
const Lista: React.FC = () => {
  const [gals, setGals] = useState<any[] | null>(null);
  const [criando, setCriando] = useState(false);
  const [aba, setAba] = useState<'ativas' | 'arquivadas'>('ativas');
  const [clientes, setClientes] = useState<any[]>([]);
  const [clienteId, setClienteId] = useState('');
  const [parametros, setParametros] = useSearchParams();
  const [f, setF] = useState({ cliente_nome: '', titulo: '', data_sessao: '', prazo: '', fotos_contratadas: '10', entrega_dias: 10, senha: '', cliente_whatsapp: '', cliente_email: '' });
  const [msg, setMsg] = useState('');
  const [criandoG, setCriandoG] = useState(false);
  const nav = useNavigate();
  const destaque = (useLocation().state as any)?.destaque as string | undefined;
  const [filtro, setFiltro] = useState('');
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<'recentes' | 'antigas' | 'nome'>('recentes');
  const atualizar = useCallback(() => api('listar')
    .then((j) => setGals(j.galerias.map((g: any) => ({ ...g, capa: linkEstavel(`${g.id}:${g.capa_foto_id}`, g.capa) }))))
    .catch((e) => setMsg(e.message)), []);
  useAtualizar(atualizar);
  const escolherCliente = (c?: any) => {
    setClienteId(c?.id ?? '');
    setF((v) => ({ ...v, cliente_nome: c?.nome ?? '', cliente_whatsapp: c?.whatsapp ?? '', cliente_email: c?.email ?? '' }));
  };
  useEffect(() => {
    api('clientes').then((j) => {
      setClientes(j.clientes);
      // Veio do botão "Galeria" na tela de clientes: abre o formulário já preenchido.
      const pedido = j.clientes.find((c: any) => c.id === parametros.get('cliente'));
      if (pedido) { escolherCliente(pedido); setCriando(true); setParametros({}, { replace: true }); }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const arquivadas = (gals ?? []).filter((g) => g.status === 'arquivada').length;
  const situacao = (g: any): string => (g.status === 'enviada' && (g.pedidos || []).some((p: any) => p.status === 'aguardando_pagamento') ? 'falta_pagar' : g.status);
  const contar = (s: string) => (gals ? gals.filter((g) => situacao(g) === s).length : null);
  const termo = simples(busca.trim());
  // A busca procura em todas, inclusive nas arquivadas; cartões e abas valem quando não há busca.
  const visiveis = gals?.filter((g) => (termo ? simples(`${g.cliente_nome} ${g.titulo}`).includes(termo)
    : filtro ? situacao(g) === filtro
    : aba === 'arquivadas' ? g.status === 'arquivada' : g.status !== 'arquivada' && g.status !== 'entregue'))
    .sort((a, b) => (ordem === 'nome' ? a.cliente_nome.localeCompare(b.cliente_nome, 'pt-BR')
      : (ordem === 'recentes' ? -1 : 1) * String(a.criada_em).localeCompare(String(b.criada_em))));
  const criar = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(''); setCriandoG(true);
    try { const g = await api('criar', { ...f, cliente_id: clienteId, fotos_contratadas: Number(f.fotos_contratadas) }); nav(`/estudio/${g.id}`); }
    catch (err: any) { setMsg(err.message); setCriandoG(false); }
  };
  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-10">
      <Cabecalho titulo="Galerias" texto="Crie a galeria, envie as prévias da pré-curadoria e mande o link para o cliente."
        acao={<button className={botao} onClick={() => setCriando((v) => !v)}>{criando ? <X size={14} /> : <Plus size={14} />} {criando ? 'Fechar' : 'Nova galeria'}</button>} />
      <Cartoes ativo={filtro} onEscolher={(f) => { setFiltro(f); setBusca(''); }} itens={[
        { id: 'selecao_finalizada', rotulo: 'Prontas para você', valor: contar('selecao_finalizada'), cor: 'text-[#f0cf86]', destaque: true },
        { id: 'falta_pagar', rotulo: 'Falta pagar', valor: contar('falta_pagar'), cor: 'text-amber-300' },
        { id: 'enviada', rotulo: 'Com o cliente', valor: contar('enviada'), cor: 'text-sky-300' },
        { id: 'rascunho', rotulo: 'Rascunhos', valor: contar('rascunho'), cor: 'text-white' },
      ]} />

      {criando && (
        <form onSubmit={criar} className="mt-8 border border-zinc-800 bg-black/80 p-6 grid md:grid-cols-2 gap-4">
          {clientes.length > 0 && (
            <label className="md:col-span-2 text-xs text-zinc-400">Cliente já cadastrado
              <select className={`${campo} mt-1`} value={clienteId} onChange={(e) => escolherCliente(clientes.find((c) => c.id === e.target.value))}>
                <option value="">Cliente novo (entra no cadastro automaticamente)</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.whatsapp ? ` · ${c.whatsapp}` : ''}</option>)}
              </select>
            </label>
          )}
          <label className="text-xs text-zinc-400">Nome do cliente *<input required className={`${campo} mt-1`} value={f.cliente_nome} onChange={(e) => setF({ ...f, cliente_nome: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">Título da galeria<input className={`${campo} mt-1`} placeholder="Retratos · Projeto Liderança" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">Data da sessão<input type="date" className={`${campo} mt-1`} value={f.data_sessao} onChange={(e) => setF({ ...f, data_sessao: e.target.value })} /></label>
          <div>
            <label className="text-xs text-zinc-400">Prazo para escolher<input type="date" className={`${campo} mt-1`} value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} /></label>
            <AtalhosPrazo valor={f.prazo} onEscolher={(prazo) => setF((v) => ({ ...v, prazo }))} />
          </div>
          <label className="text-xs text-zinc-400">Fotos incluídas no pacote<input type="number" min={0} className={`${campo} mt-1`} value={f.fotos_contratadas} onChange={(e) => setF({ ...f, fotos_contratadas: e.target.value })} /></label>
          <div className="text-xs text-zinc-400">Entrega das fotos tratadas em até
            <PrazoEntrega valor={f.entrega_dias} onEscolher={(entrega_dias) => setF((v) => ({ ...v, entrega_dias }))} />
            <p className="text-[11px] text-zinc-600 mt-2">É o prazo que aparece na tela de obrigado do cliente.</p>
          </div>
          <label className="text-xs text-zinc-400">Senha para o cliente (opcional)<input className={`${campo} mt-1`} value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">WhatsApp do cliente<input className={`${campo} mt-1`} placeholder="48 99999-9999" value={f.cliente_whatsapp} onChange={(e) => setF({ ...f, cliente_whatsapp: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">E-mail do cliente<input type="email" className={`${campo} mt-1`} value={f.cliente_email} onChange={(e) => setF({ ...f, cliente_email: e.target.value })} /></label>
          <div className="md:col-span-2 flex items-center gap-4"><Acao type="submit" classe={botao} ocupado={criandoG} fazendo="Criando a galeria…">Criar e enviar fotos</Acao>{msg && <span className="text-sm text-red-400">{msg}</span>}</div>
          <p className="md:col-span-2 text-xs text-zinc-600">Preço das fotos extras: tabela progressiva (1–4 R$ 40 · 5–9 R$ 37 · 10–19 R$ 35 · 20–40 R$ 30).</p>
        </form>
      )}

      {gals?.some((g) => g.status === 'selecao_finalizada') && (
        <div className="aviso-selecao mt-8 border border-[#d4a54a] bg-[#d4a54a]/10 p-5" role="status">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#f0cf86]">✨ Seleção pronta para você</p>
          <p className="mt-2 flex flex-wrap gap-2">
            {gals.filter((g) => g.status === 'selecao_finalizada').map((g) => (
              <Link key={g.id} to={`/estudio/${g.id}`} className="border border-[#d4a54a]/50 px-3 py-1.5 text-sm text-white hover:bg-[#d4a54a] hover:text-black">{g.cliente_nome} terminou a escolha →</Link>
            ))}
          </p>
        </div>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        <label className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input className={`${campo} !bg-black/70 pl-11`} placeholder="Buscar galeria por nome ou título" aria-label="Buscar galeria" value={busca} onChange={(e) => { setBusca(e.target.value); setFiltro(''); }} />
        </label>
        <select className={`${campo} !bg-black/70 !w-auto`} aria-label="Ordenar galerias" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}>
          <option value="recentes">Mais recentes primeiro</option>
          <option value="antigas">Mais antigas primeiro</option>
          <option value="nome">Nome (A–Z)</option>
        </select>
      </div>

      <div className="mt-3 flex gap-2">
        {(['ativas', 'arquivadas'] as const).map((a) => (
          <button key={a} onClick={() => { setAba(a); setFiltro(''); setBusca(''); }} className={`px-4 py-2 text-[11px] uppercase tracking-[0.2em] border bg-black/60 ${aba === a && !filtro && !termo ? 'border-[#d4a54a] text-[#f0cf86]' : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}>
            {a === 'ativas' ? 'Ativas' : `Lixeira (${arquivadas})`}
          </button>
        ))}
      </div>

      {aba === 'ativas' && !filtro && !termo && gals?.some((g) => g.status === 'entregue') && (
        <p className="mt-3 text-xs text-zinc-500">As galerias já entregues ficam na aba <Link to="/estudio/entregas" className="text-[#f0cf86] underline underline-offset-4">Entregas</Link>.</p>
      )}

      <div className="mt-4 border border-zinc-800/80 divide-y divide-zinc-900 bg-black/75 backdrop-blur-md">
        {gals === null && <p className="p-6 text-zinc-500 text-sm">{msg || 'Carregando…'}</p>}
        {visiveis?.length === 0 && <p className="p-6 text-zinc-500 text-sm">{termo ? 'Nenhuma galeria com esse nome.' : filtro ? 'Nenhuma galeria nessa situação.' : aba === 'arquivadas' ? 'Nenhuma galeria arquivada.' : 'Nenhuma galeria ativa. Clique em “Nova galeria”.'}</p>}
        {visiveis?.map((g) => {
          const pagos = (g.pedidos || []).filter((p: any) => p.status === 'pago').reduce((s: number, p: any) => s + Number(p.total), 0);
          const aguardando = (g.pedidos || []).some((p: any) => p.status === 'aguardando_pagamento');
          return (
            <Link key={g.id} to={`/estudio/${g.id}`} className={`linha-viva flex flex-wrap items-center gap-x-6 gap-y-2 p-3 md:p-4 ${destaque === g.id ? 'linha-nova' : ''}`}>
              <div className="min-w-[220px] flex-1 flex items-center gap-4">
                <Mini src={g.capa} nome={g.cliente_nome} />
                <div className="min-w-0">
                  <p className="text-white truncate">{g.cliente_nome}</p>
                  <p className="text-xs text-zinc-500 truncate">{g.titulo}</p>
                  <p className="text-[10px] text-zinc-600 mt-1">criada em {dataBR(String(g.criada_em))}</p>
                </div>
              </div>
              <span className="text-xs text-zinc-400">{g.fotos?.[0]?.count ?? 0} fotos · {g.selecoes?.[0]?.count ?? 0}/{g.fotos_contratadas} escolhidas</span>
              {aguardando && g.status !== 'enviada' && <span className="text-[10px] uppercase tracking-[0.15em] text-amber-300">Pagamento pendente</span>}
              {pagos > 0 && <span className="text-xs text-emerald-300">{brl(pagos)} recebido</span>}
              <Selo s={g.status === 'enviada' && aguardando ? 'falta_pagar' : g.status} />
              <MenuGaleria id={g.id} nome={g.cliente_nome} status={g.status} aoMudar={atualizar} />
            </Link>
          );
        })}
      </div>
    </div>
  );
};

/* ——— Envio das prévias (direto para o R2) ——— */
const miniatura = async (arquivo: File) => {
  const img = await createImageBitmap(arquivo);
  const escala = Math.min(1, 640 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.82));
  return { blob, largura: img.width, altura: img.height };
};

/** Desenho da marca d'água (o mesmo que o servidor aplica nas fotos importadas do Drive). */
let ladrilhoDaMarca: Promise<ImageBitmap> | null = null;
const marcaDagua = () => (ladrilhoDaMarca ??= fetch('/marca-dagua.png').then((r) => { if (!r.ok) throw new Error('Não achei o desenho da marca d\'água.'); return r.blob(); }).then((b) => createImageBitmap(b)));

/** Prévia da seleção: reduzida (1100 px) e com a marca d'água gravada. O original nunca vai para a galeria do cliente. */
const previaMarcada = async (arquivo: File) => {
  const [img, marca] = await Promise.all([createImageBitmap(arquivo), marcaDagua()]);
  const escala = Math.min(1, 1100 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  ctx.fillStyle = ctx.createPattern(marca, 'repeat')!;
  ctx.fillRect(0, 0, c.width, c.height);
  return new Promise<Blob>((r, falha) => c.toBlob((b) => (b ? r(b) : falha(new Error(`Não consegui preparar ${arquivo.name}.`))), 'image/jpeg', 0.8));
};

const Envio: React.FC<{ id: string; onFim: () => void }> = ({ id, onFim }) => {
  const [estado, setEstado] = useState<{ feitas: number; total: number; erro?: string } | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const enviar = async (lista: FileList | File[]) => {
    const arquivos = [...lista].filter((f) => /\.(jpe?g)$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
    if (!arquivos.length) return setEstado({ feitas: 0, total: 0, erro: 'Selecione as fotos .jpg da pasta “aprovadas” da pré-curadoria.' });
    setEstado({ feitas: 0, total: arquivos.length });
    try {
      for (let i = 0; i < arquivos.length; i += 20) {
        const lote = arquivos.slice(i, i + 20);
        const { links } = await api('assinar_envio', { id, arquivos: lote.map((f) => f.name) });
        const fotos: any[] = [];
        let k = 0;
        // 4 envios em paralelo: rápido sem travar a internet
        await Promise.all(Array.from({ length: 4 }, async () => {
          while (k < lote.length) {
            const j = k++; const f = lote[j]; const l = links[j];
            const { blob, largura, altura } = await miniatura(f);
            const put = (url: string, corpo: Blob) => fetch(url, { method: 'PUT', body: corpo, headers: { 'content-type': 'image/jpeg' } })
              .then((r) => { if (!r.ok) throw new Error(`Falha ao enviar ${f.name} (${r.status})`); });
            await put(l.previa, await previaMarcada(f)); await put(l.mini, blob);
            fotos[j] = { arquivo: f.name, largura, altura };
            setEstado((s) => s && { ...s, feitas: s.feitas + 1 });
          }
        }));
        await api('registrar_fotos', { id, fotos });
      }
      onFim();
    } catch (e: any) { setEstado((s) => ({ feitas: s?.feitas ?? 0, total: s?.total ?? 0, erro: e.message })); }
  };
  const enviando = estado && !estado.erro && estado.feitas < estado.total;
  return (
    <div
      className="border border-dashed border-zinc-700 p-8 text-center hover:border-[#d4a54a] transition-colors"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (!enviando) enviar(e.dataTransfer.files); }}
    >
      <Upload className="mx-auto text-[#d4a54a]" />
      <p className="text-white mt-3">Arraste aqui as fotos da pasta <b>PRE-CURADORIA/aprovadas</b></p>
      <p className="text-xs text-zinc-500 mt-1">ou</p>
      <button className={`${botaoLinha} mt-3`} disabled={!!enviando} onClick={() => entrada.current?.click()}>Escolher fotos</button>
      <input ref={entrada} type="file" accept="image/jpeg" multiple hidden onChange={(e) => e.target.files && enviar(e.target.files)} />
      {estado && (
        <div className="mt-6 max-w-md mx-auto">
          <div className="h-1 bg-zinc-800"><div className="h-full bg-[#d4a54a] transition-all" style={{ width: `${estado.total ? (estado.feitas / estado.total) * 100 : 0}%` }} /></div>
          <p className="text-xs text-zinc-400 mt-2">{estado.erro ? <span className="text-red-400">{estado.erro}</span> : `${estado.feitas} de ${estado.total} enviadas`}</p>
        </div>
      )}
    </div>
  );
};

/* ——— Apagar a galeria de vez ——— */
const ApagarGaleria: React.FC<{ id: string; pagos: number }> = ({ id, pagos }) => {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [msg, setMsg] = useState('');
  const [indo, setIndo] = useState(false);
  const nav = useNavigate();
  if (!aberto) {
    return <button className={`${botaoLinha} !border-red-900 !text-red-400 hover:!border-red-500 md:ml-auto`} onClick={() => setAberto(true)}><Trash2 size={13} /> Apagar galeria</button>;
  }
  return (
    <form className="w-full border border-red-900 p-5 mt-2" onSubmit={async (e) => {
      e.preventDefault(); setIndo(true); setMsg('');
      try { await api('apagar_galeria', { id, confirmacao: texto.trim().toUpperCase() }); nav('/estudio'); }
      catch (err: any) { setMsg(err.message); setIndo(false); }
    }}>
      <p className="text-white text-sm">Apagar esta galeria de vez?</p>
      <p className="text-xs text-zinc-400 mt-2 leading-relaxed">Somem as fotos enviadas, a escolha do cliente e os pedidos. Não dá para desfazer. O cadastro do cliente continua. Se quiser só tirar da lista, use “Arquivar”.</p>
      {pagos > 0 && <p className="text-xs text-amber-300 mt-2">Atenção: há {pagos === 1 ? '1 pedido pago' : `${pagos} pedidos pagos`} aqui. O registro dessa venda some do painel.</p>}
      <label className="block text-xs text-zinc-400 mt-4">Digite APAGAR para confirmar
        <input autoFocus className={`${campo} mt-1 !max-w-xs block`} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-3 mt-4">
        <button className={`${botaoLinha} !border-red-700 !text-red-300`} disabled={indo || texto.trim().toUpperCase() !== 'APAGAR'}>{indo ? 'Apagando…' : 'Apagar de vez'}</button>
        <button type="button" className={botaoLinha} onClick={() => { setAberto(false); setTexto(''); setMsg(''); }}>Cancelar</button>
        {msg && <span className="text-sm text-red-400">{msg}</span>}
      </div>
    </form>
  );
};

/* ——— Detalhe da galeria ——— */
const Detalhe: React.FC<{ id: string }> = ({ id }) => {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [copiado, setCopiado] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviada, setEnviada] = useState<{ email: string; codigo: string } | null>(null);
  const [paraCliente, setParaCliente] = useState(true);
  const [paraMim, setParaMim] = useState(false);
  const nav = useNavigate();
  // Ao atualizar sozinho, mantém os links das miniaturas (valem 3 h) para as fotos não recarregarem a cada vez.
  const links = useRef(new Map<string, { url: string; ate: number }>());
  const carregar = useCallback(() => api('detalhe', undefined, `&id=${id}`).then((j) => {
    j.fotos = j.fotos.map((f: any) => {
      const antigo = links.current.get(f.id);
      if (antigo && antigo.ate > Date.now()) return { ...f, mini: antigo.url };
      links.current.set(f.id, { url: f.mini, ate: Date.now() + 2 * 3600_000 });
      return f;
    });
    setD(j);
  }).catch((e) => setMsg(e.message)), [id]);
  useAtualizar(carregar, 60_000);
  if (!d) return <p className="p-10 text-zinc-500">{msg || 'Carregando…'}</p>;
  const g = d.galeria;
  const link = `${location.origin}/galeria/${g.slug}`;
  const escolhidas = d.fotos.filter((f: any) => d.selecionadas.includes(f.id));
  const numeros = escolhidas.map((f: any) => (f.arquivo.match(/(\d+)(?=\.[^.]+$)/) || [, f.arquivo])[1]);
  const copiar = async (texto: string, qual: string) => { await navigator.clipboard.writeText(texto); setCopiado(qual); setTimeout(() => setCopiado(''), 2000); };
  const mudar = async (campos: Record<string, unknown>) => { await api('atualizar', { id, ...campos }); carregar(); };
  const linkCliente = g.codigo_acesso ? `${link}?acesso=${g.codigo_acesso}` : link;
  const primeiroNome = g.cliente_nome.split(' ')[0];
  const mensagemWhats = `Olá, ${primeiroNome}! ✨ Suas fotos estão prontas para você escolher.

É só tocar no link:
${linkCliente}

Se pedir senha: ${g.codigo_acesso ?? ''}${g.prazo ? `
Prazo para escolher: até ${dataBR(g.prazo)}` : ''}

Qualquer dúvida, estou por aqui. Mac Frois`;
  const whatsapp = linkWhats(g.cliente_whatsapp, mensagemWhats);
  const vaiParaCliente = paraCliente && !!g.cliente_email;
  const algumEmail = vaiParaCliente || paraMim;
  const liberar = async (acao: 'liberar' | 'reenviar', enviarEmail = true) => {
    const primeiraVez = g.status === 'rascunho';
    setAviso(enviarEmail && algumEmail ? 'Enviando…' : 'Liberando…');
    try {
      const r = await api(acao, { id, enviar_email: enviarEmail && algumEmail, para_cliente: vaiParaCliente, para_mim: paraMim });
      const falha = (v: string) => String(v).replace(/^falhou: /, '');
      const frases = [
        r.email === 'enviado' ? `E-mail enviado para ${g.cliente_email} com o link e a senha ${r.codigo}.`
        : r.email === 'sem_email' ? 'O cliente não tem e-mail cadastrado: envie pelo WhatsApp.'
        : r.email === 'nao_configurado' ? 'O envio de e-mail ainda não está configurado neste servidor.'
        : r.email === 'nao_pedido' ? 'Nada foi enviado ao cliente.'
        : `O e-mail para o cliente falhou: ${falha(r.email)}`,
        r.copia === 'enviado' ? `Sua cópia foi para ${d.email_estudio}.`
        : !r.copia || r.copia === 'nao_pedido' ? ''
        : `Sua cópia não saiu: ${r.copia === 'nao_configurado' ? 'e-mail não configurado.' : falha(r.copia)}`,
      ];
      setAviso(`Galeria liberada com a senha ${r.codigo}. ${frases.filter(Boolean).join(' ')}`);
      await carregar();
      if (primeiraVez && enviarEmail) setEnviada({ email: r.email, codigo: r.codigo });
    } catch (e: any) { setAviso(e.message); }
  };
  const destinatarios = (
    <fieldset className="w-full flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-300">
      <legend className="sr-only">Quem recebe o e-mail</legend>
      <span className="text-zinc-500">E-mail com o link e a senha para:</span>
      <label className={`inline-flex items-center gap-2 ${g.cliente_email ? '' : 'text-zinc-600'}`}>
        <input type="checkbox" className="accent-[#d4a54a]" checked={vaiParaCliente} disabled={!g.cliente_email} onChange={(e) => setParaCliente(e.target.checked)} />
        {g.cliente_email ? <span className="break-all">o cliente ({g.cliente_email})</span> : 'o cliente (sem e-mail cadastrado)'}
      </label>
      <label className="inline-flex items-center gap-2">
        <input type="checkbox" className="accent-[#d4a54a]" checked={paraMim} onChange={(e) => setParaMim(e.target.checked)} />
        <span className="break-all">mim, uma cópia ({d.email_estudio})</span>
      </label>
    </fieldset>
  );

  const capa = d.fotos.find((f: any) => f.id === g.capa_foto_id) ?? d.fotos[0];

  return (
    <>
    {/* Fundo: a capa desta galeria, desfocada e escura, para não disputar com as informações */}
    <div className="fundo-galeria" aria-hidden="true">
      {capa && <div key={capa.id} className="fundo-foto" style={{ backgroundImage: `url("${capa.mini}")` }} />}
      <div className="fundo-veu" />
    </div>
    {enviada && (
      <Enviada cliente={g.cliente_nome} email={enviada.email === 'enviado' ? g.cliente_email : null} codigo={enviada.codigo}
        capa={capa?.mini} whatsapp={whatsapp} onVoltar={() => nav('/estudio', { state: { destaque: id } })} onFicar={() => setEnviada(null)} />
    )}
    <div className="relative z-[1] max-w-6xl mx-auto px-4 md:px-8 py-10">
      <Link to="/estudio" className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-zinc-500 hover:text-white"><ArrowLeft size={14} /> Galerias</Link>
      <div className="flex flex-wrap items-end justify-between gap-4 mt-4">
        <div><h1 className="font-serif text-3xl text-white">{g.cliente_nome}</h1><p className="text-sm text-zinc-500 mt-1">{g.titulo} · sessão {dataBR(g.data_sessao)}</p>
          <EditarPrazo valor={g.prazo} emailEnviado={!!g.email_enviado_em} onSalvar={(prazo) => mudar({ prazo })} />
          <div className="mt-3 flex flex-wrap items-center gap-x-3 text-xs text-zinc-400">Entrega das fotos tratadas em até
            <PrazoEntrega valor={g.entrega_dias ?? 15} onEscolher={(entrega_dias) => { mudar({ entrega_dias }).catch((e) => alert(e.message)); }} />
          </div></div>
        <Selo s={g.status} />
      </div>

      {/* Envio ao cliente */}
      <div className="mt-8 border border-zinc-800 p-5">
        {g.status === 'rascunho' ? (
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[240px]">
              <p className="text-white">Pronta para enviar?</p>
              <p className="text-xs text-zinc-500 mt-1">Ao liberar, o sistema cria uma senha de acesso. Escolha abaixo quem recebe o e-mail; sem marcar ninguém, você envia pelo WhatsApp.</p>
            </div>
            <Acao classe={botao} disabled={!d.fotos.length} onClick={() => liberar('liberar')} fazendo={algumEmail ? 'Liberando e enviando…' : 'Liberando…'}>{algumEmail ? 'Liberar e enviar e-mail' : 'Liberar sem e-mail'}</Acao>
            {destinatarios}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[240px]">
              <code className="text-sm text-[#f0cf86] break-all">{link}</code>
              {g.codigo_acesso && <p className="text-xs text-zinc-400 mt-2">Senha de acesso: <b className="font-mono tracking-[0.3em] text-white text-sm">{g.codigo_acesso}</b></p>}
              {g.email_enviado_em && <p className="text-[11px] text-zinc-500 mt-1">E-mail enviado em {new Date(g.email_enviado_em).toLocaleString('pt-BR')}</p>}
            </div>
            <LinkAcao classe={botao} href={whatsapp} fazendo="Abrindo o WhatsApp…">Enviar no WhatsApp</LinkAcao>
            <button className={botaoLinha} onClick={() => copiar(mensagemWhats, 'msg')}>{copiado === 'msg' ? <Check size={14} /> : <Copy size={14} />} {copiado === 'msg' ? 'Copiado!' : 'Copiar mensagem'}</button>
            <button className={botaoLinha} onClick={() => copiar(linkCliente, 'link')}>{copiado === 'link' ? <Check size={14} /> : <Copy size={14} />} {copiado === 'link' ? 'Copiado!' : 'Copiar link'}</button>
            <a className={botaoLinha} href={`/galeria/${g.slug}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Ver como cliente</a>
            {!g.codigo_acesso && <Acao classe={botaoLinha} onClick={() => liberar('liberar', false)} fazendo="Criando a senha…">Criar senha de acesso</Acao>}
            <div className="w-full flex flex-wrap items-center gap-4 border-t border-zinc-900 pt-3 mt-1">
              <div className="flex-1 min-w-[240px]">{destinatarios}</div>
              <Acao classe={botaoLinha} disabled={!algumEmail} onClick={() => liberar('reenviar')} fazendo="Enviando e-mail…">{g.email_enviado_em ? 'Reenviar e-mail' : 'Enviar e-mail'}</Acao>
            </div>
          </div>
        )}
        {aviso && <p className="mt-4 text-sm text-[#f0cf86]">{aviso}</p>}
      </div>

      {(g.status === 'rascunho' || g.status === 'enviada') && d.fotos.length > 0 && (
        <RegistrarEscolha key={`escolha-${id}`} id={id} fotos={d.fotos} selecionadas={d.selecionadas} contratadas={g.fotos_contratadas} onFim={carregar} />
      )}

      {/* Pedidos */}
      {d.pedidos.length > 0 && (
        <section className="mt-10">
          <h2 className="text-[11px] uppercase tracking-[0.3em] text-zinc-400 mb-3">Pedidos</h2>
          <div className="border border-zinc-900 divide-y divide-zinc-900">
            {d.pedidos.filter((p: any) => p.status !== 'cancelado').map((p: any) => (
              <div key={p.id} className="p-5 flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-[220px]">
                  <p className="text-white">{brl(p.total)} <span className="text-xs text-zinc-500 ml-2">código {p.codigo}</span></p>
                  <p className="text-xs text-zinc-500 mt-1">{(p.itens || []).filter((i: any) => i.valor > 0).map((i: any) => i.nome).join(' · ') || 'Sem custo extra'}</p>
                </div>
                {p.status === 'pago'
                  ? <><span className="text-xs text-emerald-300">{p.forma === 'cartao' && p.asaas_id ? `Pago no cartão em ${p.cartao_parcelas}× (cliente pagou ${brl(Number(p.cobranca_total))}) ` : p.asaas_id ? 'Pago por Pix no Asaas ' : 'Pago '}{p.pago_em ? new Date(p.pago_em).toLocaleString('pt-BR') : ''}</span>
                     {p.forma === 'pix' && !p.asaas_id && <button className="text-[10px] uppercase tracking-[0.15em] text-zinc-500 hover:text-white" onClick={async () => { await api('pedido_pago', { pedido_id: p.id, pago: false }); carregar(); }}>desfazer</button>}</>
                  : <><span className="text-xs text-amber-300">{!p.asaas_id ? 'Cliente ainda não gerou o pagamento' : p.forma === 'cartao' ? `Cartão em ${p.cartao_parcelas}× ainda não aprovado` : 'Pix no Asaas ainda não pago'}</span>
                     {p.asaas_id && <Acao classe={botao} fazendo="Conferindo no Asaas…" onClick={async () => {
                       try { const r = await api('conferir_pagamento', { pedido_id: p.id }); if (!r.pago) alert('O Asaas ainda não aprovou este pagamento.'); carregar(); }
                       catch (e: any) { alert(e.message); }
                     }}>Conferir no Asaas</Acao>}
                     <Acao classe={botao} icone={<Check size={14} />} fazendo="Registrando…" onClick={async () => { await api('pedido_pago', { pedido_id: p.id, pago: true }); await carregar(); }}>Recebi por fora</Acao></>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Selecionadas em destaque, acima da galeria completa */}
      <Selecionadas fotos={escolhidas} contratadas={g.fotos_contratadas} fechada={['selecao_finalizada', 'entregue'].includes(g.status)} numeros={numeros}
        copiado={copiado === 'lr'} onCopiar={() => copiar(numeros.join(' '), 'lr')} onReabrir={() => mudar({ status: 'enviada' })} />

      {!['rascunho', 'enviada'].includes(g.status) && d.selecionadas.length > 0 && (
        <SepararEscolhidas key={`separar-${id}`} id={id} quantas={d.selecionadas.length} />
      )}

      {!['rascunho', 'enviada'].includes(g.status) && (
        <div className="mt-3 flex flex-wrap items-center gap-4 border border-[#d4a54a]/40 bg-black/60 p-5">
          <p className="flex-1 min-w-[240px] text-xs text-zinc-400 leading-relaxed">Fotos tratadas: passar para a “Entrega”, liberar o download e enviar ao cliente é tudo na aba Entregas.</p>
          <Link className={botao} to={`/estudio/entregas?abrir=${id}`}>Fazer a entrega <ArrowRight size={14} /></Link>
        </div>
      )}

      <TodasAsFotos key={id} fotos={d.fotos} selecionadas={d.selecionadas} capaId={g.capa_foto_id} podeRemover={g.status !== 'selecao_finalizada'}
        envio={['rascunho', 'enviada'].includes(g.status) ? <><PuxarDaEscolha id={id} onFim={carregar} /><Envio id={id} onFim={carregar} /></> : undefined}
        onCapa={(fotoId) => mudar({ capa_foto_id: fotoId })}
        onRemover={async (f) => { if (confirm(`Remover ${f.arquivo} da galeria?`)) { await api('remover_foto', { foto_id: f.id }); carregar(); } }} />

      <section className="mt-12 border-t border-zinc-900 pt-6 flex flex-wrap gap-3">
        {g.status !== 'entregue' && g.status !== 'rascunho' && <Acao classe={botaoLinha} fazendo="Marcando…" onClick={() => mudar({ status: 'entregue' })}>Marcar como entregue</Acao>}
        {g.status !== 'arquivada' && <Acao classe={botaoLinha} fazendo="Arquivando…" onClick={() => mudar({ status: 'arquivada' })}>Arquivar (sai da lista e o link deixa de abrir)</Acao>}
        {g.status === 'arquivada' && <Acao classe={botaoLinha} fazendo="Desarquivando…" onClick={() => mudar({ status: 'enviada' })}>Desarquivar</Acao>}
        <ApagarGaleria id={id} pagos={d.pedidos.filter((p: any) => p.status === 'pago' && Number(p.total) > 0).length} />
      </section>
    </div>
    </>
  );
};

/* ——— Página ——— */
/** Endereços de /estudio/… que são abas, não galerias. */
const ABAS = ['clientes', 'entregas'];
export const Estudio: React.FC = () => {
  const { id } = useParams();
  const [logado, setLogado] = useState<boolean | null>(null);
  useEffect(() => {
    document.title = 'Estúdio · Mac Frois';
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) { robots = document.createElement('meta'); robots.setAttribute('name', 'robots'); document.head.appendChild(robots); }
    robots.setAttribute('content', 'noindex, nofollow');
    api('eu').then(() => setLogado(true)).catch(() => setLogado(false));
  }, []);
  return (
    <div className="min-h-screen bg-black text-zinc-200" style={{ fontFamily: 'Montserrat, sans-serif' }}>
      {logado && (!id || ABAS.includes(id)) && <FundoVivo />}
      {logado && (
        <header className="relative z-[2] border-b border-zinc-900 bg-black/75 backdrop-blur">
          <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
            <Link to="/estudio" className="font-serif text-base sm:text-lg text-white whitespace-nowrap">MAC <span className="text-[#d4a54a]">FROIS</span> <span className="hidden sm:inline text-[10px] tracking-[0.3em] text-zinc-500 ml-2">ESTÚDIO</span></Link>
            <nav className="flex gap-3 sm:gap-4 md:gap-8 text-[10px] sm:text-[11px] uppercase tracking-[0.1em] sm:tracking-[0.25em] ml-auto mr-3 sm:mr-4 md:mr-8">
              {([['Galerias', ''], ['Clientes', 'clientes'], ['Entregas', 'entregas']] as const).map(([nome, aba]) => (
                <Link key={nome} to={aba ? `/estudio/${aba}` : '/estudio'} aria-current={(ABAS.includes(id ?? '') ? id : '') === aba ? 'page' : undefined}
                  className={(ABAS.includes(id ?? '') ? id : '') === aba ? 'text-[#f0cf86]' : 'text-zinc-300 hover:text-white'}>{nome}</Link>
              ))}
            </nav>
            <button className="inline-flex items-center gap-2 text-xs text-zinc-500 hover:text-white" aria-label="Sair" onClick={async () => { await api('sair', {}); setLogado(false); }}><LogOut size={14} /> <span className="hidden sm:inline">Sair</span></button>
          </div>
        </header>
      )}
      {logado === null ? null : !logado ? <Entrar onOk={() => setLogado(true)} />
        : id && !ABAS.includes(id) ? <Detalhe key={id} id={id} />
        : <main className="relative z-[1]">{id === 'clientes' ? <Clientes /> : id === 'entregas' ? <Entregas /> : <Lista />}</main>}
    </div>
  );
};

export default Estudio;
