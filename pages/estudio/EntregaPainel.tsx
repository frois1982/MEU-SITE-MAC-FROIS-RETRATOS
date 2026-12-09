// Entrega das fotos tratadas (aba Entregas): passar do Tratamento para a Entrega, preparar, liberar e enviar ao cliente.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, Check, Copy, FolderOpen, Loader2, Lock, Mail, RefreshCw, Upload } from 'lucide-react';
import { api, botao, botaoLinha, campo, linkWhats } from './comum';
import { Acao, LinkAcao } from './Acao';

type Arquivo = { id: string; nome: string; tamanho: number; tipo: 'foto' | 'zip'; sala: string; previa?: boolean };
type Entrega = {
  pasta_id: string; pasta_nome: string; arquivos: Arquivo[]; status: 'preparando' | 'liberada' | 'encerrada';
  expira_em: string | null; apagar_em: string | null; impedimento: string | null; soPrevias?: boolean; amostras: string[]; guardaVencida?: boolean;
};

const PRAZOS = [5, 10, 15];
type Pasta = { id: string; nome: string; subpasta?: boolean };
type Mudanca = { movidas: number; jaNaEntrega: string[]; repetidas: string[]; outros: string[]; restam: number };
const lista = (nomes: string[]) => nomes.slice(0, 8).join(', ') + (nomes.length > 8 ? ` e mais ${nomes.length - 8}` : '');
const fotosEm = (n: number) => `${n} foto${n === 1 ? '' : 's'}`;

/** O que não passou para a "Entrega" e continua no "Tratamento". */
const sobrasDaMudanca = (m: Mudanca) => [
  m.jaNaEntrega.length ? `Ficaram no “Tratamento” porque a “Entrega” já tem arquivo com o mesmo nome: ${lista(m.jaNaEntrega)}.` : '',
  m.repetidas.length ? `Ficaram no “Tratamento” por haver duas com o mesmo nome: ${lista(m.repetidas)}.` : '',
  m.outros.length ? `Ficaram no “Tratamento” por não serem .jpg: ${lista(m.outros)}.` : '',
].filter(Boolean);
const dataHora = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/** "O cliente já baixou ..." a partir do que o site anotou (fotos e/ou o arquivo único). */
const resumoDownload = (e: { baixadas?: string[] | null; baixou_em: string; baixou_ultimo?: string | null }) => {
  const fotos = (e.baixadas ?? []).filter((x) => x !== 'zip').length;
  const partes = [(e.baixadas ?? []).includes('zip') ? 'o arquivo único (ZIP)' : '', fotos ? `${fotos} foto${fotos === 1 ? '' : 's'}` : ''].filter(Boolean);
  return `O cliente já baixou ${partes.join(' e ') || 'fotos'} · primeiro download em ${dataHora(e.baixou_em)}, último em ${dataHora(e.baixou_ultimo || e.baixou_em)}.`;
};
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
  emailCliente?: string | null; emailEstudio: string;
}> = ({ id, cliente, status, whatsappCliente, linkCliente, onMudou, emailCliente, emailEstudio }) => {
  const [dados, setDados] = useState<{ configurado: boolean; faltaBanco?: boolean; entrega: Entrega | null } | null>(null);
  const [pastas, setPastas] = useState<Pasta[] | null>(null);
  const [sobras, setSobras] = useState<string[]>([]);
  const [paraCliente, setParaCliente] = useState(true);
  const [paraMim, setParaMim] = useState(false);
  const [avisoEmail, setAvisoEmail] = useState('');
  const [pasta, setPasta] = useState('');
  const [dias, setDias] = useState(15);
  const [indo, setIndo] = useState('');
  const [andamento, setAndamento] = useState('');
  const [msg, setMsg] = useState('');
  const [envio, setEnvio] = useState<{ feitas: number; total: number } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const carregar = useCallback(() => api('entrega_ver', undefined, `&id=${id}`).then(setDados).catch((e) => setMsg(e.message)), [id]);
  useEffect(() => { carregar(); }, [carregar]);

  const e = dados?.entrega ?? null;
  const mesmoNome = (n: string) => n.trim().toLowerCase() === cliente.trim().toLowerCase();
  const atualizar = (entrega: Entrega) => setDados((d) => d && { ...d, entrega });

  const ocupado = useRef(false); // dois toques seguidos não rodam duas vezes
  const fazer = async (nome: string, fn: () => Promise<void>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setIndo(nome); setMsg('');
    try { await fn(); } catch (err: any) { setMsg(err.message); }
    finally { ocupado.current = false; setIndo(''); }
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
  // Um toque: lê a Entrega no Drive, prepara as cópias de exibição e monta o ZIP. Se parar no meio, tocar de novo continua.
  const preparar = async (pastaId: string) => {
    let { entrega } = await api('entrega_pasta', { id, pasta_id: pastaId });
    setPastas(null);
    atualizar(entrega);
    const total = entrega.arquivos.filter((a: Arquivo) => a.tipo === 'foto').length;
    if (!total) throw new Error('Não achei fotos .jpg na pasta “Entrega” deste cliente. Espere o Drive terminar de enviar e toque de novo.');
    let faltam = entrega.arquivos.filter((a: Arquivo) => a.tipo === 'foto' && !a.previa).length;
    // Foto cuja cópia falhar fica anotada e é pulada: as outras e o ZIP seguem normalmente.
    const falhas: { id: string; nome: string }[] = [];
    let semCopia = '';
    while (faltam > 0) {
      setAndamento(`Preparando as fotos: ${total - faltam} de ${total}`);
      try {
        const r = await api('entrega_copias', { id, pular: falhas.map((f) => f.id) });
        atualizar(r.entrega);
        falhas.push(...(r.falhas ?? []));
        if (r.faltam >= faltam) throw new Error('As cópias não avançaram.');
        faltam = r.faltam;
      } catch (err: any) { semCopia = err.message; break; }
    }
    if (falhas.length) semCopia = `Sem cópia de exibição: ${falhas.map((f) => f.nome).join(', ')}.`;
    const aviso = semCopia ? ` ${semCopia} Dá para liberar assim mesmo, ou arrastar essas fotos no quadro abaixo.` : '';
    // ZIP que o Mac colocou na "Entrega" por conta própria: é ele que vale, o sistema não monta outro.
    const meu = entrega.arquivos.find((a: Arquivo) => a.tipo === 'zip' && !/ - fotos em alta\.zip$/i.test(a.nome));
    if (meu) { setMsg(`Pronto: ${total} foto${total === 1 ? '' : 's'} e o seu ZIP (${meu.nome}).${aviso}`); return; }
    let antes = -1, parado = 0;
    try {
    for (;;) {
      setAndamento(antes < 0 ? `${total} fotos prontas. Montando o ZIP…` : `Montando o ZIP: ${antes}%`);
      const r = await api('entrega_zip', { id });
      if (r.zip.pronto) { atualizar(r.entrega); break; }
      const feito = Math.floor((r.zip.enviado / r.zip.total) * 100);
      parado = feito > antes ? 0 : parado + 1;
      if (parado > 5) throw new Error('O ZIP parou de avançar. Toque de novo em instantes para continuar.');
      if (parado) await new Promise((ok) => setTimeout(ok, 4000));
      antes = Math.max(antes, feito);
    }
    } catch (err: any) {
      throw new Error(`${err.message} Se não resolver: compacte as fotos no computador, coloque o ZIP na pasta “Entrega” e toque em “Liberar para o cliente”.${aviso}`);
    }
    setMsg(`Pronto: ${total} foto${total === 1 ? '' : 's'} e o ZIP. Confira, escolha o prazo e libere para o cliente.${aviso}`);
  };
  const buscarNoDrive = (pastaId?: string) => fazer('buscar', async () => {
    setSobras([]);
    setAndamento('Procurando as fotos no Drive…');
    try {
      if (pastaId) return await preparar(pastaId);
      const r = await api('entrega_pastas', undefined, `&id=${id}`);
      const dele = r.pastas.find((p: { nome: string }) => mesmoNome(p.nome));
      if (dele) return await preparar(dele.id);
      setPastas(r.pastas);
      setPasta('');
    } finally { setAndamento(''); }
  });

  // Passa as fotos já tratadas para a "Entrega" (o mesmo arquivo muda de pasta) e em seguida prepara a entrega.
  const mover = (pastaId?: string) => fazer('mover', async () => {
    setSobras([]);
    setAndamento('Olhando a pasta “Tratamento”…');
    try {
      const r = await api('drive_tratamento', { id, pasta_id: pastaId ?? (e && !e.guardaVencida ? e.pasta_id : '') });
      if (r.escolher) {
        setPastas(r.escolher); setPasta('');
        setMsg('Escolha a pasta do cliente e toque em “Mover do Tratamento para a Entrega”.');
        return;
      }
      const t = r.tratamento;
      if (!t.fotos) {
        throw new Error(`O “Tratamento” de ${t.nome} não tem fotos .jpg para mover.${t.naEntrega ? ` A “Entrega” já tem ${fotosEm(t.naEntrega)}: use “Fotos no Drive: buscar e preparar”.` : ''}`);
      }
      if (!confirm(`Mover ${fotosEm(t.fotos)} do “Tratamento” para a “Entrega” de ${t.nome}?

Confirme só se já estiverem tratadas: é esse arquivo que o cliente vai baixar.

O “Tratamento” fica sem elas, sem criar cópia. A “Escolha” não é mexida.`)) return;
      let movidas = 0;
      setAndamento(`Movendo ${fotosEm(t.fotos)} para a “Entrega”… Deixe esta página aberta.`);
      for (;;) {
        const m: Mudanca = (await api('drive_mover', { id, pasta_id: r.pasta_id })).mudanca;
        movidas += m.movidas;
        if (!m.restam) { setSobras(sobrasDaMudanca(m)); break; }
        if (!m.movidas) throw new Error('A mudança de pasta não avançou. Toque de novo em instantes.');
        setAndamento(`Movendo: ${movidas} já foram, faltam ${m.restam}. Deixe esta página aberta.`);
      }
      try { await preparar(r.pasta_id); }
      catch (err: any) {
        throw new Error(`${fotosEm(movidas)} já ${movidas === 1 ? 'está' : 'estão'} na “Entrega”, mas o preparo parou: ${err.message} Toque em “Fotos no Drive: buscar e preparar” para continuar.`);
      }
    } finally { setAndamento(''); }
  });

  const enviarEmail = () => fazer('email', async () => {
    setAvisoEmail('Enviando…');
    try {
      const r = await api('entrega_email', { id, para_cliente: paraCliente && !!emailCliente, para_mim: paraMim });
      const falha = (v: string) => String(v).replace(/^falhou: /, '');
      setAvisoEmail([
        r.email === 'enviado' ? `E-mail enviado para ${emailCliente}.`
        : r.email === 'sem_email' ? 'O cliente não tem e-mail cadastrado: envie pelo WhatsApp.'
        : r.email === 'nao_pedido' ? '' : `O e-mail para o cliente falhou: ${falha(r.email)}`,
        r.copia === 'enviado' ? `Sua cópia foi para ${emailEstudio}.` : r.copia === 'nao_pedido' ? '' : `Sua cópia não saiu: ${falha(r.copia)}`,
      ].filter(Boolean).join(' '));
    } catch (err: any) { setAvisoEmail(err.message); }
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
    const avisos = [
      e?.soPrevias ? `${e.impedimento} O cliente vê um quadro “Sem prévia” nelas, mas baixa o original normalmente.` : '',
      !e?.arquivos.some((a) => a.tipo === 'zip') ? 'Não há ZIP: o cliente baixa as fotos uma por uma. (Se você acabou de colocar um ZIP na “Entrega”, ele entra agora.)' : '',
    ].filter(Boolean);
    if (avisos.length && !confirm(`${avisos.join('\n\n')}\n\nLiberar assim mesmo?`)) return;
    atualizar((await api('entrega_liberar', { id, dias, mesmo_assim: !!e?.soPrevias })).entrega);
    setSobras([]); setAvisoEmail('');
    setMsg('Download liberado. Agora envie para o cliente pelo WhatsApp ou por e-mail.');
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

  const botaoMover = (classe: string, pastaId?: string) => (
    <Acao classe={classe} icone={<ArrowRightLeft size={14} />} disabled={!!indo && indo !== 'mover'} ocupado={indo === 'mover'} fazendo="Movendo as fotos…" onClick={() => mover(pastaId)}>Mover do Tratamento para a Entrega</Acao>
  );
  const progresso = andamento && (
    <p className="mt-3 text-sm text-white flex items-center gap-2" role="status"><Loader2 size={14} className="animate-spin text-[#d4a54a] shrink-0" /> {andamento}</p>
  );
  const explicaMover = (
    <p className="text-xs text-zinc-500 leading-relaxed max-w-xl">
      “Mover” é opcional: use quando as fotos do “Tratamento” já estiverem prontas. Elas saem de lá, vão em alta resolução para a “Entrega” e o sistema já monta o ZIP. Se você mesmo colocar as fotos na “Entrega”, use só o “Buscar e preparar”.
    </p>
  );

  const escolher = pastas && (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <select className={`${campo} !max-w-sm`} value={pasta} onChange={(ev) => setPasta(ev.target.value)} aria-label="Pasta do Drive">
        <option value="">Escolha a pasta…</option>
        {pastas.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.subpasta ? ' → pasta Entrega' : ''}</option>)}
      </select>
      <Acao classe={botao} disabled={!pasta || (!!indo && indo !== 'buscar')} ocupado={indo === 'buscar'} fazendo="Buscando e preparando…" onClick={() => buscarNoDrive(pasta)}>Buscar as fotos desta pasta</Acao>
      {pasta && pastas.find((p) => p.id === pasta)?.subpasta !== false && botaoMover(botaoLinha, pasta)}
      <button className={botaoLinha} onClick={() => setPastas(null)}>Cancelar</button>
      {!pastas.some((p) => mesmoNome(p.nome)) && (
        <div className="w-full flex flex-wrap items-center gap-3">
          <p className="text-xs text-amber-300">{pastas.length ? 'Não há pasta com o nome deste cliente.' : 'Nenhuma pasta encontrada.'}</p>
          <Acao classe={botaoLinha} icone={<FolderOpen size={13} />} disabled={!!indo && indo !== 'criar'} ocupado={indo === 'criar'} fazendo="Criando a pasta…" onClick={criarPasta}>Criar a pasta deste cliente</Acao>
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
            As fotos tratadas precisam estar na subpasta “Entrega” do cliente. Você pode trazê-las do “Tratamento” pelo botão abaixo ou colocá-las lá você mesmo, soltas, e esperar o Drive terminar de enviar. Só o que estiver na “Entrega” vai para o cliente.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {botaoMover(botao)}
            <Acao classe={botaoLinha} icone={<FolderOpen size={14} />} disabled={!!indo && indo !== 'buscar'} ocupado={indo === 'buscar'} fazendo="Buscando e preparando…" onClick={() => buscarNoDrive()}>Fotos no Drive: buscar e preparar</Acao>
            {!pastas && <Acao classe={botaoLinha} disabled={!!indo && indo !== 'pastas'} ocupado={indo === 'pastas'} fazendo="Procurando…" onClick={verPastas}>Escolher outra pasta</Acao>}
          </div>
          <div className="mt-3">{explicaMover}</div>
          {progresso}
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
          {!zips.length && <p className="text-xs text-amber-300 mt-1">Ainda sem ZIP. Toque em “Buscar e preparar”. Se ele falhar, coloque um ZIP seu na pasta “Entrega”, ou libere assim: o cliente baixa uma por uma.</p>}
          {e.amostras.length > 0 && (
            <div className="mt-4 flex gap-2 overflow-x-auto">{e.amostras.map((a, i) => <img key={i} src={a} alt="" loading="lazy" className="h-20 w-auto bg-zinc-900" />)}</div>
          )}

          {e.status === 'liberada' && e.expira_em && !e.guardaVencida && (
            <div className="mt-5 border-t border-zinc-900 pt-4">
              <p className="inline-flex items-center gap-2 text-sm text-emerald-300"><Check size={15} /> No ar para o cliente até {dia(e.expira_em)}</p>
              {e.apagar_em && <p className="text-xs text-zinc-500 mt-1">Guarda dos arquivos até {dia(e.apagar_em)}.</p>}
              <p className={`text-xs mt-1 ${e.baixou_em ? 'text-sky-300' : 'text-zinc-500'}`}>
                {e.baixou_em ? resumoDownload(e) : 'O cliente ainda não baixou nada.'}
              </p>
              <h3 className="mt-5 text-[11px] uppercase tracking-[0.3em] text-zinc-400">Enviar para o cliente</h3>
              <div className="mt-3 flex flex-wrap gap-3">
                <LinkAcao classe={botao} href={linkWhats(whatsappCliente, mensagem)} fazendo="Abrindo o WhatsApp…">Enviar no WhatsApp</LinkAcao>
                <button className={botaoLinha} onClick={async () => { await navigator.clipboard.writeText(mensagem); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }}>
                  {copiado ? <Check size={14} /> : <Copy size={14} />} {copiado ? 'Copiado!' : 'Copiar mensagem'}
                </button>
              </div>
              <fieldset className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-300">
                <legend className="sr-only">Quem recebe o e-mail</legend>
                <span className="text-zinc-500">E-mail com o link para:</span>
                <label className={`inline-flex items-center gap-2 ${emailCliente ? '' : 'text-zinc-600'}`}>
                  <input type="checkbox" className="accent-[#d4a54a]" checked={paraCliente && !!emailCliente} disabled={!emailCliente} onChange={(ev) => setParaCliente(ev.target.checked)} />
                  {emailCliente ? <span className="break-all">o cliente ({emailCliente})</span> : 'o cliente (sem e-mail cadastrado)'}
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" className="accent-[#d4a54a]" checked={paraMim} onChange={(ev) => setParaMim(ev.target.checked)} />
                  <span className="break-all">mim, uma cópia ({emailEstudio})</span>
                </label>
              </fieldset>
              <Acao classe={`${botaoLinha} mt-3`} icone={<Mail size={13} />} disabled={(!!indo && indo !== 'email') || !((paraCliente && emailCliente) || paraMim)} ocupado={indo === 'email'} fazendo="Enviando e-mail…" onClick={enviarEmail}>Enviar e-mail</Acao>
              {avisoEmail && <p className="mt-3 text-sm text-[#f0cf86]" role="status">{avisoEmail}</p>}
              <div className="mt-6 border-t border-zinc-900 pt-4">
                <Acao classe={`${botaoLinha} !border-red-900 !text-red-400`} icone={<Lock size={13} />} disabled={!!indo && indo !== 'encerrar'} ocupado={indo === 'encerrar'} fazendo="Encerrando…" onClick={encerrar}>Encerrar agora</Acao>
              </div>
            </div>
          )}

          {e.guardaVencida && (
            <div className="mt-5 border-t border-zinc-900 pt-4">
              <p className="text-xs text-zinc-400 leading-relaxed">O prazo de guarda terminou{e.apagar_em && ` em ${dia(e.apagar_em)}`}: o cliente não acessa mais, e as cópias de exibição são apagadas pela limpeza diária. Para uma nova entrega, use outra pasta.</p>
              <Acao classe={`${botaoLinha} mt-3`} disabled={!!indo && indo !== 'pastas'} ocupado={indo === 'pastas'} fazendo="Procurando…" onClick={verPastas}>Trocar de pasta</Acao>
              {escolher}
            </div>
          )}

          {e.status !== 'liberada' && !e.guardaVencida && (
            <div className="mt-5 border-t border-zinc-900 pt-4">
              {e.status === 'encerrada' && <p className="text-xs text-zinc-400 mb-4">Entrega encerrada: o cliente não consegue mais baixar. Para abrir de novo, releia a pasta e libere.</p>}
              <div className="flex flex-wrap items-center gap-3">
                <Acao classe={botao} icone={<RefreshCw size={14} />} disabled={!!indo && indo !== 'buscar'} ocupado={indo === 'buscar'} fazendo="Buscando e preparando…" onClick={() => buscarNoDrive(e.pasta_id)}>Fotos no Drive: buscar e preparar</Acao>
                {botaoMover(botaoLinha)}
                <Acao classe={botaoLinha} disabled={!!indo && indo !== 'pastas'} ocupado={indo === 'pastas'} fazendo="Procurando…" onClick={verPastas}>Trocar de pasta</Acao>
              </div>
              <div className="mt-3 mb-4">
                <p className="text-xs text-zinc-500 mb-2">Mudou as fotos no Drive? Toque em “Buscar e preparar”: o ZIP é refeito.</p>
                {explicaMover}
                {progresso}
                {escolher}
              </div>
              {prontas < fotos.length && !andamento && (
                <div className="border border-dashed border-zinc-700 p-6 text-center hover:border-[#d4a54a]"
                  onDragOver={(ev) => ev.preventDefault()} onDrop={(ev) => { ev.preventDefault(); if (!indo) enviar(ev.dataTransfer.files); }}>
                  <Upload className="mx-auto text-[#d4a54a]" />
                  <p className="text-sm text-white mt-3">Se o botão acima não conseguir, arraste aqui as mesmas fotos da pasta</p>
                  <p className="text-xs text-zinc-500 mt-1">Só sobem cópias leves, para o cliente ver na tela. O download é do original no Drive.</p>
                  <Acao classe={`${botaoLinha} mt-3`} disabled={!!indo && indo !== 'envio'} ocupado={indo === 'envio'} fazendo={envio ? `Enviando ${envio.feitas} de ${envio.total}…` : 'Enviando…'} onClick={() => entrada.current?.click()}>Escolher fotos</Acao>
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
                <Acao classe={botao} disabled={(!!e.impedimento && !e.soPrevias) || (!!indo && indo !== 'liberar') || status === 'rascunho' || status === 'arquivada'} ocupado={indo === 'liberar'} fazendo="Liberando…" onClick={liberar}>Liberar para o cliente</Acao>
              </div>
              {e.impedimento && <p className="text-xs text-amber-300 mt-2">{e.impedimento}</p>}
              {(status === 'rascunho' || status === 'arquivada') && <p className="text-xs text-amber-300 mt-2">O cliente ainda não consegue abrir esta galeria.</p>}
              <p className="text-xs text-zinc-500 mt-3">Depois de liberar, aparecem aqui os botões para enviar por WhatsApp e por e-mail.</p>
            </div>
          )}
        </>
      )}
      {sobras.map((s) => <p key={s} className="mt-3 text-xs text-amber-300 break-words">{s}</p>)}
      {msg && dados && <p className="mt-4 text-sm text-[#f0cf86]" role="alert">{msg}</p>}
    </section>
  );
};
