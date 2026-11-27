// Painel do Mac: entrar, criar galerias, enviar as prévias da pré-curadoria, acompanhar seleções e pedidos.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, ExternalLink, Loader2, LogOut, Plus, Trash2, Upload, X } from 'lucide-react';

const api = async (acao: string, dados?: Record<string, unknown>, query = '') => {
  const r = await fetch(`/api/estudio?acao=${acao}${query}`, {
    method: dados ? 'POST' : 'GET',
    headers: dados ? { 'content-type': 'application/json' } : undefined,
    body: dados ? JSON.stringify(dados) : undefined,
    credentials: 'same-origin',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erro || `Erro ${r.status}`), { status: r.status });
  return j;
};

const brl = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = (d?: string | null) => (d ? new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR') : '—');
const STATUS: Record<string, [string, string]> = {
  rascunho: ['Rascunho', 'text-zinc-400 border-zinc-700'],
  enviada: ['Com o cliente', 'text-sky-300 border-sky-800'],
  selecao_finalizada: ['Seleção recebida', 'text-amber-300 border-amber-700'],
  entregue: ['Entregue', 'text-emerald-300 border-emerald-800'],
  arquivada: ['Arquivada', 'text-zinc-500 border-zinc-800'],
};
const Selo: React.FC<{ s: string }> = ({ s }) => {
  const [t, c] = STATUS[s] ?? [s, 'text-zinc-400 border-zinc-700'];
  return <span className={`inline-block border px-2 py-0.5 text-[10px] uppercase tracking-[0.15em] ${c}`}>{t}</span>;
};
const campo = 'w-full bg-zinc-950 border border-zinc-800 px-4 py-3 text-sm text-white focus:outline-none focus:border-[#d4a54a]';
const botao = 'inline-flex items-center justify-center gap-2 bg-[#d4a54a] text-black px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#f0cf86] disabled:opacity-40';
const botaoLinha = 'inline-flex items-center justify-center gap-2 border border-zinc-700 text-zinc-200 px-4 py-2.5 text-[11px] uppercase tracking-[0.15em] hover:border-[#d4a54a] hover:text-white disabled:opacity-40';

/* ——— Entrar ——— */
const Entrar: React.FC<{ onOk: () => void }> = ({ onOk }) => {
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState('');
  const [indo, setIndo] = useState(false);
  return (
    <div className="min-h-screen grid place-items-center px-4">
      <form className="w-full max-w-sm" onSubmit={async (e) => {
        e.preventDefault(); setIndo(true); setMsg('');
        try { await api('entrar', { senha }); onOk(); } catch (err: any) { setMsg(err.message); } finally { setIndo(false); }
      }}>
        <p className="font-serif text-2xl text-white">MAC <span className="text-[#d4a54a]">FROIS</span></p>
        <p className="text-[10px] uppercase tracking-[0.4em] text-zinc-500 mt-2">Estúdio · painel de galerias</p>
        <input type="password" autoFocus autoComplete="current-password" className={`${campo} mt-10`} placeholder="Senha do painel" value={senha} onChange={(e) => setSenha(e.target.value)} />
        {msg && <p className="text-sm text-red-400 mt-3">{msg}</p>}
        <button className={`${botao} w-full mt-4`} disabled={indo || !senha}>{indo ? <Loader2 size={14} className="animate-spin" /> : null} Entrar</button>
      </form>
    </div>
  );
};

/* ——— Lista de galerias + criar ——— */
const Lista: React.FC = () => {
  const [gals, setGals] = useState<any[] | null>(null);
  const [criando, setCriando] = useState(false);
  const [f, setF] = useState({ cliente_nome: '', titulo: '', data_sessao: '', prazo: '', fotos_contratadas: '10', senha: '', cliente_whatsapp: '', cliente_email: '' });
  const [msg, setMsg] = useState('');
  const nav = useNavigate();
  useEffect(() => { api('listar').then((j) => setGals(j.galerias)).catch((e) => setMsg(e.message)); }, []);
  const criar = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg('');
    try { const g = await api('criar', { ...f, fotos_contratadas: Number(f.fotos_contratadas) }); nav(`/estudio/${g.id}`); }
    catch (err: any) { setMsg(err.message); }
  };
  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-10">
      <div className="flex items-center justify-between gap-4">
        <div><h1 className="font-serif text-3xl text-white">Galerias</h1><p className="text-sm text-zinc-500 mt-1">Crie a galeria, envie as prévias da pré-curadoria e mande o link para o cliente.</p></div>
        <button className={botao} onClick={() => setCriando((v) => !v)}>{criando ? <X size={14} /> : <Plus size={14} />} {criando ? 'Fechar' : 'Nova galeria'}</button>
      </div>

      {criando && (
        <form onSubmit={criar} className="mt-8 border border-zinc-800 p-6 grid md:grid-cols-2 gap-4">
          <label className="text-xs text-zinc-400">Nome do cliente *<input required className={`${campo} mt-1`} value={f.cliente_nome} onChange={(e) => setF({ ...f, cliente_nome: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">Título da galeria<input className={`${campo} mt-1`} placeholder="Retratos · Projeto Liderança" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">Data da sessão<input type="date" className={`${campo} mt-1`} value={f.data_sessao} onChange={(e) => setF({ ...f, data_sessao: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">Prazo para escolher<input type="date" className={`${campo} mt-1`} value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">Fotos incluídas no pacote<input type="number" min={0} className={`${campo} mt-1`} value={f.fotos_contratadas} onChange={(e) => setF({ ...f, fotos_contratadas: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">Senha para o cliente (opcional)<input className={`${campo} mt-1`} value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">WhatsApp do cliente<input className={`${campo} mt-1`} placeholder="48 99999-9999" value={f.cliente_whatsapp} onChange={(e) => setF({ ...f, cliente_whatsapp: e.target.value })} /></label>
          <label className="text-xs text-zinc-400">E-mail do cliente<input type="email" className={`${campo} mt-1`} value={f.cliente_email} onChange={(e) => setF({ ...f, cliente_email: e.target.value })} /></label>
          <div className="md:col-span-2 flex items-center gap-4"><button className={botao}>Criar e enviar fotos</button>{msg && <span className="text-sm text-red-400">{msg}</span>}</div>
          <p className="md:col-span-2 text-xs text-zinc-600">Preço das fotos extras: tabela progressiva (1–4 R$ 40 · 5–9 R$ 37 · 10–19 R$ 35 · 20–40 R$ 30).</p>
        </form>
      )}

      <div className="mt-8 border border-zinc-900 divide-y divide-zinc-900">
        {gals === null && <p className="p-6 text-zinc-500 text-sm">{msg || 'Carregando…'}</p>}
        {gals?.length === 0 && <p className="p-6 text-zinc-500 text-sm">Nenhuma galeria ainda. Clique em “Nova galeria”.</p>}
        {gals?.map((g) => {
          const pagos = (g.pedidos || []).filter((p: any) => p.status === 'pago').reduce((s: number, p: any) => s + Number(p.total), 0);
          const aguardando = (g.pedidos || []).some((p: any) => p.status === 'aguardando_pagamento');
          return (
            <Link key={g.id} to={`/estudio/${g.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-5 hover:bg-zinc-950">
              <div className="min-w-0 flex-1"><p className="text-white">{g.cliente_nome}</p><p className="text-xs text-zinc-500 truncate">{g.titulo}</p></div>
              <span className="text-xs text-zinc-400">{g.fotos?.[0]?.count ?? 0} fotos · {g.selecoes?.[0]?.count ?? 0}/{g.fotos_contratadas} escolhidas</span>
              {aguardando && <span className="text-[10px] uppercase tracking-[0.15em] text-amber-300">Pagamento pendente</span>}
              {pagos > 0 && <span className="text-xs text-emerald-300">{brl(pagos)} recebido</span>}
              <Selo s={g.status} />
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
            await put(l.previa, f); await put(l.mini, blob);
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

/* ——— Detalhe da galeria ——— */
const Detalhe: React.FC<{ id: string }> = ({ id }) => {
  const [d, setD] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [copiado, setCopiado] = useState('');
  const [aviso, setAviso] = useState('');
  const carregar = useCallback(() => api('detalhe', undefined, `&id=${id}`).then(setD).catch((e) => setMsg(e.message)), [id]);
  useEffect(() => { carregar(); }, [carregar]);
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
  const whatsapp = `https://wa.me/${g.cliente_whatsapp ? '55' + String(g.cliente_whatsapp).replace(/\D/g, '').replace(/^55/, '') : ''}?text=${encodeURIComponent(mensagemWhats)}`;
  const liberar = async (acao: 'liberar' | 'reenviar', enviarEmail = true) => {
    setAviso('Enviando…');
    try {
      const r = await api(acao, { id, enviar_email: enviarEmail });
      setAviso(
        r.email === 'enviado' ? `E-mail enviado para ${g.cliente_email} com o link e a senha ${r.codigo}.`
        : r.email === 'sem_email' ? `Galeria liberada com a senha ${r.codigo}. Sem e-mail cadastrado: envie pelo WhatsApp.`
        : r.email === 'nao_configurado' ? `Galeria liberada (senha ${r.codigo}), mas o envio de e-mail ainda não está configurado neste servidor.`
        : `Galeria liberada (senha ${r.codigo}), mas o e-mail falhou: ${String(r.email).replace(/^falhou: /, '')}`,
      );
      carregar();
    } catch (e: any) { setAviso(e.message); }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-8 py-10">
      <Link to="/estudio" className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-zinc-500 hover:text-white"><ArrowLeft size={14} /> Galerias</Link>
      <div className="flex flex-wrap items-end justify-between gap-4 mt-4">
        <div><h1 className="font-serif text-3xl text-white">{g.cliente_nome}</h1><p className="text-sm text-zinc-500 mt-1">{g.titulo} · sessão {dataBR(g.data_sessao)} · prazo {dataBR(g.prazo)}</p></div>
        <Selo s={g.status} />
      </div>

      {/* Envio ao cliente */}
      <div className="mt-8 border border-zinc-800 p-5">
        {g.status === 'rascunho' ? (
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[240px]">
              <p className="text-white">Pronta para enviar?</p>
              <p className="text-xs text-zinc-500 mt-1">
                Ao liberar, o sistema cria uma senha de acesso{g.cliente_email ? <> e envia um e-mail para <b className="text-zinc-300">{g.cliente_email}</b> com o link e a senha</> : ' (sem e-mail cadastrado: você envia pelo WhatsApp)'}.
              </p>
            </div>
            <button className={botao} disabled={!d.fotos.length} onClick={() => liberar('liberar')}>{g.cliente_email ? 'Liberar e enviar e-mail' : 'Liberar galeria'}</button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[240px]">
              <code className="text-sm text-[#f0cf86] break-all">{link}</code>
              {g.codigo_acesso && <p className="text-xs text-zinc-400 mt-2">Senha de acesso: <b className="font-mono tracking-[0.3em] text-white text-sm">{g.codigo_acesso}</b></p>}
              {g.email_enviado_em && <p className="text-[11px] text-zinc-500 mt-1">E-mail enviado em {new Date(g.email_enviado_em).toLocaleString('pt-BR')}</p>}
            </div>
            <a className={botao} href={whatsapp} target="_blank" rel="noopener noreferrer">Enviar no WhatsApp</a>
            <button className={botaoLinha} onClick={() => copiar(mensagemWhats, 'msg')}>{copiado === 'msg' ? <Check size={14} /> : <Copy size={14} />} Copiar mensagem</button>
            <button className={botaoLinha} onClick={() => copiar(linkCliente, 'link')}>{copiado === 'link' ? <Check size={14} /> : <Copy size={14} />} Copiar link</button>
            <a className={botaoLinha} href={`/galeria/${g.slug}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Ver como cliente</a>
            {g.cliente_email && <button className={botaoLinha} onClick={() => liberar('reenviar')}>Reenviar e-mail</button>}
            {!g.codigo_acesso && <button className={botaoLinha} onClick={() => liberar('liberar', false)}>Criar senha de acesso</button>}
          </div>
        )}
        {aviso && <p className="mt-4 text-sm text-[#f0cf86]">{aviso}</p>}
      </div>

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
                     {p.asaas_id && <button className={botao} onClick={async () => {
                       try { const r = await api('conferir_pagamento', { pedido_id: p.id }); if (!r.pago) alert('O Asaas ainda não aprovou este pagamento.'); carregar(); }
                       catch (e: any) { alert(e.message); }
                     }}>Conferir no Asaas</button>}
                     <button className={botao} onClick={async () => { await api('pedido_pago', { pedido_id: p.id, pago: true }); carregar(); }}><Check size={14} /> Recebi por fora</button></>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Seleção do cliente */}
      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-[11px] uppercase tracking-[0.3em] text-zinc-400">Escolhidas pelo cliente: {escolhidas.length} de {g.fotos_contratadas} incluídas</h2>
          {escolhidas.length > 0 && (
            <button className={botaoLinha} onClick={() => copiar(numeros.join(' '), 'lr')}>
              {copiado === 'lr' ? <Check size={14} /> : <Copy size={14} />} Copiar filtro do Lightroom
            </button>
          )}
        </div>
        {escolhidas.length > 0
          ? <p className="text-xs text-zinc-500 mb-3">No Lightroom: Biblioteca → Filtro de texto → “Nome do arquivo” → “Contém” → cole. Fica: {numeros.slice(0, 6).join(' ')}{numeros.length > 6 ? ' …' : ''}</p>
          : <p className="text-xs text-zinc-600">O cliente ainda não escolheu.</p>}
        {g.status === 'selecao_finalizada' && <button className={`${botaoLinha} mb-4`} onClick={() => mudar({ status: 'enviada' })}>Reabrir para o cliente alterar</button>}
      </section>

      {/* Fotos */}
      <section className="mt-6">
        <h2 className="text-[11px] uppercase tracking-[0.3em] text-zinc-400 mb-3">Fotos da galeria ({d.fotos.length})</h2>
        {['rascunho', 'enviada'].includes(g.status) && <Envio id={id} onFim={carregar} />}
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 mt-4">
          {d.fotos.map((f: any) => {
            const sel = d.selecionadas.includes(f.id);
            return (
              <figure key={f.id} className={`relative group ${sel ? 'outline outline-2 outline-[#d4a54a]' : ''}`}>
                <img src={f.mini} alt={f.arquivo} loading="lazy" className="w-full aspect-[2/3] object-cover bg-zinc-900" />
                <figcaption className="absolute inset-x-0 bottom-0 bg-black/70 text-[10px] text-zinc-300 px-1.5 py-1 truncate">{f.arquivo}</figcaption>
                {g.capa_foto_id === f.id && <span className="absolute top-1 left-1 bg-[#d4a54a] text-black text-[9px] px-1.5 uppercase tracking-wider">capa</span>}
                <div className="absolute top-1 right-1 hidden group-hover:flex gap-1">
                  {g.capa_foto_id !== f.id && <button title="Usar como capa" className="bg-black/80 text-[9px] text-white px-1.5 py-1 uppercase" onClick={() => mudar({ capa_foto_id: f.id })}>capa</button>}
                  {g.status !== 'selecao_finalizada' && <button title="Remover foto" className="bg-black/80 text-white p-1" onClick={async () => { if (confirm(`Remover ${f.arquivo} da galeria?`)) { await api('remover_foto', { foto_id: f.id }); carregar(); } }}><Trash2 size={12} /></button>}
                </div>
              </figure>
            );
          })}
        </div>
      </section>

      <section className="mt-12 border-t border-zinc-900 pt-6 flex flex-wrap gap-3">
        {g.status !== 'entregue' && g.status !== 'rascunho' && <button className={botaoLinha} onClick={() => mudar({ status: 'entregue' })}>Marcar como entregue</button>}
        {g.status !== 'arquivada' && <button className={botaoLinha} onClick={() => mudar({ status: 'arquivada' })}>Arquivar (o link deixa de abrir)</button>}
        {g.status === 'arquivada' && <button className={botaoLinha} onClick={() => mudar({ status: 'enviada' })}>Desarquivar</button>}
      </section>
    </div>
  );
};

/* ——— Página ——— */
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
      {logado && (
        <header className="border-b border-zinc-900">
          <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
            <Link to="/estudio" className="font-serif text-lg text-white">MAC <span className="text-[#d4a54a]">FROIS</span> <span className="text-[10px] tracking-[0.3em] text-zinc-500 ml-2">ESTÚDIO</span></Link>
            <button className="inline-flex items-center gap-2 text-xs text-zinc-500 hover:text-white" onClick={async () => { await api('sair', {}); setLogado(false); }}><LogOut size={14} /> Sair</button>
          </div>
        </header>
      )}
      {logado === null ? null : logado ? (id ? <Detalhe id={id} /> : <Lista />) : <Entrar onOk={() => setLogado(true)} />}
    </div>
  );
};

export default Estudio;
