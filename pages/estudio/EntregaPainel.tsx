// Entrega das fotos tratadas: escolher a pasta do Drive, enviar as cópias de exibição e liberar para o cliente.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, FolderOpen, Loader2, Lock, RefreshCw, Upload } from 'lucide-react';
import { api, botao, botaoLinha, campo, linkWhats } from './comum';

type Arquivo = { id: string; nome: string; tamanho: number; tipo: 'foto' | 'zip'; sala: string; previa?: boolean };
type Entrega = {
  pasta_id: string; pasta_nome: string; arquivos: Arquivo[]; status: 'preparando' | 'liberada' | 'encerrada';
  expira_em: string | null; apagar_em: string | null; impedimento: string | null; amostras: string[]; guardaVencida?: boolean;
};

const PRAZOS = [5, 10, 15];
const dia = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const tamanho = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);

/** Cópia leve em JPG, com o lado maior limitado. O original não é alterado. */
const reduzir = async (arquivo: File, lado: number, qualidade: number) => {
  const img = await createImageBitmap(arquivo);
  const escala = Math.min(1, lado / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const blob: Blob = await new Promise((r, falha) => c.toBlob((b) => (b ? r(b) : falha(new Error(`Não consegui reduzir ${arquivo.name}.`))), 'image/jpeg', qualidade));
  const medidas = { largura: img.width, altura: img.height };
  img.close();
  return { blob, ...medidas };
};

export const EntregaPainel: React.FC<{
  id: string; cliente: string; status: string; whatsappCliente?: string | null; linkCliente: string; onMudou: () => void;
}> = ({ id, cliente, status, whatsappCliente, linkCliente, onMudou }) => {
  const [dados, setDados] = useState<{ configurado: boolean; faltaBanco?: boolean; entrega: Entrega | null } | null>(null);
  const [pastas, setPastas] = useState<{ id: string; nome: string }[] | null>(null);
  const [pasta, setPasta] = useState('');
  const [dias, setDias] = useState(15);
  const [indo, setIndo] = useState('');
  const [msg, setMsg] = useState('');
  const [envio, setEnvio] = useState<{ feitas: number; total: number } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const carregar = useCallback(() => api('entrega_ver', undefined, `&id=${id}`).then(setDados).catch((e) => setMsg(e.message)), [id]);
  useEffect(() => { carregar(); }, [carregar]);

  const e = dados?.entrega ?? null;
  const mesmoNome = (n: string) => n.trim().toLowerCase() === cliente.trim().toLowerCase();
  const atualizar = (entrega: Entrega) => setDados((d) => d && { ...d, entrega });

  const fazer = async (nome: string, fn: () => Promise<void>) => {
    setIndo(nome); setMsg('');
    try { await fn(); } catch (err: any) { setMsg(err.message); }
    finally { setIndo(''); }
  };

  const verPastas = () => fazer('pastas', async () => {
    const r = await api('entrega_pastas', undefined, `&id=${id}`);
    setPastas(r.pastas);
    setPasta(e?.pasta_id ?? r.pastas.find((p: { nome: string }) => mesmoNome(p.nome))?.id ?? '');
  });
  const criarPasta = () => fazer('criar', async () => {
    const r = await api('entrega_criar_pasta', { id });
    setPastas(r.pastas);
    setPasta(r.escolhida);
    setMsg('Pasta criada no seu Drive. Coloque as fotos tratadas (e o ZIP) dentro da subpasta “Entrega” e toque em “Usar esta pasta”.');
  });
  const ligarPasta = (pastaId: string) => fazer('pasta', async () => {
    atualizar((await api('entrega_pasta', { id, pasta_id: pastaId })).entrega);
    setPastas(null);
  });

  // As mesmas fotos que estão na pasta do Drive, escolhidas no computador: só as cópias leves sobem.
  const enviar = (lista: FileList | File[]) => fazer('envio', async () => {
    if (!e) return;
    const porNome = new Map<string, Arquivo>();
    for (const a of e.arquivos) if (a.tipo === 'foto') porNome.set(a.nome.toLowerCase(), a);
    const todas = [...lista].filter((f) => /\.jpe?g$/i.test(f.name));
    const pares = todas.map((f) => ({ f, a: porNome.get(f.name.toLowerCase()) })).filter((p): p is { f: File; a: Arquivo } => !!p.a && !p.a.previa);
    const fora = todas.filter((f) => !porNome.has(f.name.toLowerCase())).map((f) => f.name);
    if (!pares.length) throw new Error(fora.length ? `Nenhuma dessas fotos está na pasta do Drive (ex.: ${fora[0]}).` : 'Essas fotos já tinham sido enviadas.');
    setEnvio({ feitas: 0, total: pares.length });
    try {
      for (let i = 0; i < pares.length; i += 20) {
        const lote = pares.slice(i, i + 20);
        const { links } = await api('entrega_assinar', { id, ids: lote.map((p) => p.a.id) });
        const fotos: { id: string; largura: number; altura: number }[] = [];
        let k = 0;
        await Promise.all(Array.from({ length: 3 }, async () => {
          while (k < lote.length) {
            const j = k++; const { f, a } = lote[j];
            const grande = await reduzir(f, 2048, 0.86);
            const mini = await reduzir(f, 640, 0.8);
            for (const [url, blob] of [[links[j].previa, grande.blob], [links[j].mini, mini.blob]] as [string, Blob][]) {
              const r = await fetch(url, { method: 'PUT', body: blob, headers: { 'content-type': 'image/jpeg' } });
              if (!r.ok) throw new Error(`Falha ao enviar ${f.name} (${r.status}).`);
            }
            fotos[j] = { id: a.id, largura: grande.largura, altura: grande.altura };
            setEnvio((s) => s && { ...s, feitas: s.feitas + 1 });
          }
        }));
        atualizar((await api('entrega_previas', { id, fotos })).entrega);
      }
      if (fora.length) setMsg(`${fora.length} arquivo(s) não estão na pasta do Drive e foram ignorados (ex.: ${fora[0]}).`);
    } finally { setEnvio(null); }
  });

  const liberar = () => fazer('liberar', async () => {
    atualizar((await api('entrega_liberar', { id, dias })).entrega);
    onMudou();
  });
  const encerrar = () => {
    if (!confirm('Encerrar agora? O cliente deixa de ver e de baixar as fotos. Os arquivos continuam no seu Drive.')) return;
    fazer('encerrar', async () => { atualizar((await api('entrega_encerrar', { id })).entrega); onMudou(); });
  };

  const fotos = e?.arquivos.filter((a) => a.tipo === 'foto') ?? [];
  const zips = e?.arquivos.filter((a) => a.tipo === 'zip') ?? [];
  const prontas = fotos.filter((a) => a.previa).length;
  const salas = new Set(fotos.map((a) => a.sala).filter(Boolean)).size;
  const mensagem = e?.expira_em ? `Olá, ${cliente.split(' ')[0]}! ✨ Suas fotos tratadas estão prontas.

Toque no link para ver e baixar:
${linkCliente}

O download fica disponível até ${dia(e.expira_em)}.

Mac Frois` : '';

  const escolher = pastas && (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <select className={`${campo} !max-w-sm`} value={pasta} onChange={(ev) => setPasta(ev.target.value)} aria-label="Pasta do Drive">
        <option value="">Escolha a pasta…</option>
        {pastas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
      <button className={botao} disabled={!pasta || !!indo} onClick={() => ligarPasta(pasta)}>{indo === 'pasta' ? 'Lendo a pasta…' : 'Usar esta pasta'}</button>
      <button className={botaoLinha} onClick={() => setPastas(null)}>Cancelar</button>
      {!pastas.some((p) => mesmoNome(p.nome)) && (
        <div className="w-full flex flex-wrap items-center gap-3">
          <p className="text-xs text-amber-300">{pastas.length ? 'Não há pasta com o nome deste cliente.' : 'Nenhuma pasta encontrada.'}</p>
          <button className={botaoLinha} disabled={!!indo} onClick={criarPasta}><FolderOpen size={13} /> {indo === 'criar' ? 'Criando…' : 'Criar a pasta deste cliente'}</button>
        </div>
      )}
    </div>
  );

  return (
    <section className="mt-10 border border-[#d4a54a]/40 bg-black/60 p-5" aria-label="Entrega das fotos tratadas">
      <h2 className="text-[12px] uppercase tracking-[0.3em] text-white">Entrega das fotos tratadas</h2>

      {!dados && <p className="mt-3 text-xs text-zinc-500">{msg || 'Carregando…'}</p>}
      {dados?.faltaBanco && <p className="mt-3 text-xs text-amber-300">Falta atualizar o banco (arquivo supabase/005_entregas.sql) para ligar a entrega pelo site.</p>}
      {dados && !dados.faltaBanco && !dados.configurado && <p className="mt-3 text-xs text-amber-300">A ligação com o Google Drive ainda não está configurada neste servidor.</p>}

      {dados?.configurado && !dados.faltaBanco && !e && (
        <>
          <p className="mt-3 text-xs text-zinc-400 leading-relaxed max-w-xl">
            Coloque as fotos tratadas (e o ZIP com todas) na pasta do cliente, em “Mac Frois - Entregas”, dentro da subpasta “Entrega”. Só o que estiver nela vai para o cliente; subpastas viram “salas” na exposição.
          </p>
          {!pastas && <button className={`${botao} mt-4`} disabled={!!indo} onClick={verPastas}><FolderOpen size={14} /> {indo === 'pastas' ? 'Procurando…' : 'Escolher a pasta do Drive'}</button>}
          {escolher}
        </>
      )}

      {dados?.configurado && e && (
        <>
          <p className="mt-3 text-sm text-white inline-flex items-center gap-2"><FolderOpen size={15} className="text-[#d4a54a]" /> {e.pasta_nome}</p>
          <p className="text-xs text-zinc-500 mt-1">
            {fotos.length} foto{fotos.length === 1 ? '' : 's'}{salas > 0 && ` · ${salas} sala${salas > 1 ? 's' : ''}`}
            {zips.length ? ` · ZIP: ${zips.map((z) => `${z.nome} (${tamanho(z.tamanho)})`).join(', ')}` : ''}
          </p>
          {!zips.length && <p className="text-xs text-amber-300 mt-1">Sem ZIP na pasta: o botão “Baixar todas” não vai aparecer para o cliente.</p>}
          {e.amostras.length > 0 && (
            <div className="mt-4 flex gap-2 overflow-x-auto">{e.amostras.map((a, i) => <img key={i} src={a} alt="" loading="lazy" className="h-20 w-auto bg-zinc-900" />)}</div>
          )}

          {e.status === 'liberada' && e.expira_em && !e.guardaVencida && (
            <div className="mt-5 border-t border-zinc-900 pt-4">
              <p className="inline-flex items-center gap-2 text-sm text-emerald-300"><Check size={15} /> No ar para o cliente até {dia(e.expira_em)}</p>
              {e.apagar_em && <p className="text-xs text-zinc-500 mt-1">Guarda dos arquivos até {dia(e.apagar_em)}.</p>}
              <div className="mt-4 flex flex-wrap gap-3">
                <a className={botao} href={linkWhats(whatsappCliente, mensagem)} target="_blank" rel="noopener noreferrer">Avisar no WhatsApp</a>
                <button className={botaoLinha} onClick={async () => { await navigator.clipboard.writeText(mensagem); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }}>
                  {copiado ? <Check size={14} /> : <Copy size={14} />} Copiar mensagem
                </button>
                <button className={`${botaoLinha} !border-red-900 !text-red-400`} disabled={!!indo} onClick={encerrar}><Lock size={13} /> {indo === 'encerrar' ? 'Encerrando…' : 'Encerrar agora'}</button>
              </div>
            </div>
          )}

          {e.guardaVencida && (
            <div className="mt-5 border-t border-zinc-900 pt-4">
              <p className="text-xs text-zinc-400 leading-relaxed">O prazo de guarda terminou{e.apagar_em && ` em ${dia(e.apagar_em)}`}: o cliente não acessa mais, e as cópias de exibição são apagadas pela limpeza diária. Para uma nova entrega, use outra pasta.</p>
              <button className={`${botaoLinha} mt-3`} disabled={!!indo} onClick={verPastas}>Trocar de pasta</button>
              {escolher}
            </div>
          )}

          {e.status !== 'liberada' && !e.guardaVencida && (
            <div className="mt-5 border-t border-zinc-900 pt-4">
              {e.status === 'encerrada' && <p className="text-xs text-zinc-400 mb-4">Entrega encerrada: o cliente não consegue mais baixar. Para abrir de novo, releia a pasta e libere.</p>}
              {prontas < fotos.length && (
                <div className="border border-dashed border-zinc-700 p-6 text-center hover:border-[#d4a54a]"
                  onDragOver={(ev) => ev.preventDefault()} onDrop={(ev) => { ev.preventDefault(); if (!indo) enviar(ev.dataTransfer.files); }}>
                  <Upload className="mx-auto text-[#d4a54a]" />
                  <p className="text-sm text-white mt-3">Arraste aqui as mesmas fotos da pasta (pelo computador, pode ser direto do Google Drive)</p>
                  <p className="text-xs text-zinc-500 mt-1">Só sobem cópias leves, para o cliente ver na tela. O download é do original no Drive.</p>
                  <button className={`${botaoLinha} mt-3`} disabled={!!indo} onClick={() => entrada.current?.click()}>Escolher fotos</button>
                  <input ref={entrada} type="file" accept="image/jpeg" multiple hidden onChange={(ev) => { if (ev.target.files) enviar([...ev.target.files]); ev.target.value = ''; }} />
                </div>
              )}
              <p className="text-xs text-zinc-400 mt-3" role="status">
                {envio ? `Enviando cópias: ${envio.feitas} de ${envio.total}` : `Cópias de exibição: ${prontas} de ${fotos.length}`}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <span className="text-xs text-zinc-400">Download aberto por</span>
                {PRAZOS.map((p) => (
                  <button key={p} type="button" aria-pressed={dias === p} onClick={() => setDias(p)}
                    className={`px-3 py-2 text-xs border ${dias === p ? 'border-[#d4a54a] bg-[#d4a54a] text-black' : 'border-zinc-700 text-zinc-300 hover:border-[#d4a54a]'}`}>{p} dias</button>
                ))}
                <button className={botao} disabled={!!e.impedimento || !!indo || status === 'rascunho' || status === 'arquivada'} onClick={liberar}>
                  {indo === 'liberar' ? <><Loader2 size={14} className="animate-spin" /> Liberando…</> : 'Liberar para o cliente'}
                </button>
              </div>
              {e.impedimento && <p className="text-xs text-amber-300 mt-2">{e.impedimento}</p>}
              {(status === 'rascunho' || status === 'arquivada') && <p className="text-xs text-amber-300 mt-2">O cliente ainda não consegue abrir esta galeria.</p>}
              <div className="mt-4 flex flex-wrap gap-3">
                <button className={botaoLinha} disabled={!!indo} onClick={() => ligarPasta(e.pasta_id)}><RefreshCw size={13} /> {indo === 'pasta' ? 'Lendo…' : 'Reler a pasta'}</button>
                <button className={botaoLinha} disabled={!!indo} onClick={verPastas}>Trocar de pasta</button>
              </div>
              {escolher}
            </div>
          )}
        </>
      )}
      {msg && dados && <p className="mt-4 text-sm text-[#f0cf86]" role="alert">{msg}</p>}
    </section>
  );
};
