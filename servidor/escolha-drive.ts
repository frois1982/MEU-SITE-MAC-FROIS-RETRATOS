// "Escolha" e "Tratamento" no Drive, pelo painel (/api/estudio, ?acao=drive_...). Só chega aqui com a sessão do Mac.
//   drive_importar: monta a galeria de seleção a partir das fotos da "Escolha", algumas por pedido.
//   drive_refazer: refaz as prévias das fotos que já estão na galeria (ex.: para tirar a marca d'água antiga), aos poucos.
//   drive_separar: copia os originais escolhidos para o "Tratamento".
//   drive_tratamento / drive_mover: contam e passam as fotos tratadas do "Tratamento" para a "Entrega".
import { driveConfigurado, idDrive, medidasJpeg, pedirDrive, semTabela } from './entregas.js';
import { gravadorDeCopias, Recusa, type Servicos } from './entregas-painel.js';
import { chaveFoto } from './base.js';
import { marcarSelecao } from './marca-dagua.js';

const FOTOS_POR_PASSO = 6;
const ACOES = ['drive_importar', 'drive_refazer', 'drive_separar', 'drive_tratamento', 'drive_mover'];
const MAX_DA_GALERIA = 1000; // o banco devolve no máximo 1000 linhas por consulta

/** Nome que a galeria aceita (o mesmo critério do envio manual, só com .jpg). */
const nomeValido = (n: string) => /^[^/\\]{1,180}\.jpe?g$/i.test(n);

const simplificar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

type Pasta = { id: string; nome: string };

/**
 * De qual pasta do Drive é esta galeria: a indicada pelo Mac, a que já está ligada à entrega ou a de mesmo nome.
 * Havendo "Nome" e "Nome (2)" (cliente que voltou), ou nenhuma, quem decide é o Mac.
 */
export const pastaDaGaleria = (nome: string, pastas: Pasta[]) => {
  const alvo = simplificar(nome);
  const parecidas = pastas.filter((p) => simplificar(p.nome).replace(/ \(\d+\)$/, '') === alvo);
  return parecidas.length === 1 ? parecidas[0] : null;
};

const exigir = (r: { error?: { message: string } | null }) => {
  if (r.error) throw new Recusa(500, r.error.message);
};

export const acaoDrive = async (acao: string, galeriaId: string, corpo: any, s: Servicos) => {
  if (!ACOES.includes(acao)) throw new Recusa(400, 'Ação desconhecida.');
  const drive = s.drive ?? pedirDrive;
  if (!(s.configurado ?? driveConfigurado)()) throw new Recusa(503, 'A ligação com o Google Drive ainda não está configurada.');
  const chamar = async <T>(nome: Parameters<typeof pedirDrive>[0], dados?: Record<string, unknown>): Promise<T> => {
    try { return await drive<T>(nome, dados); }
    catch (e: any) { throw new Recusa(502, e.message); }
  };

  const { data: g } = await s.banco.from('galerias').select('id, status, cliente_nome, capa_foto_id').eq('id', galeriaId).single();
  if (!g) throw new Recusa(404, 'Galeria não encontrada.');
  if (acao === 'drive_importar' && g.status !== 'rascunho' && g.status !== 'enviada') {
    throw new Recusa(409, 'A escolha desta galeria já está fechada: não dá para acrescentar fotos.');
  }

  let pastaId = String(corpo.pasta_id || '');
  if (pastaId && !idDrive(pastaId)) throw new Recusa(400, 'Escolha a pasta.');
  if (!pastaId) {
    const ligada = await s.banco.from('entregas').select('pasta_id').eq('galeria_id', galeriaId).maybeSingle();
    if (ligada.error && !semTabela(ligada.error)) throw new Recusa(500, ligada.error.message);
    pastaId = ligada.data?.pasta_id || '';
  }
  if (!pastaId) {
    const pastas = await chamar<Pasta[]>('pastas');
    const achada = pastaDaGaleria(g.cliente_nome, pastas);
    if (!achada) return { escolher: pastas };
    pastaId = achada.id;
  }

  if (acao === 'drive_tratamento' || acao === 'drive_mover') {
    // Com o download no ar, qualquer foto que entre na "Entrega" apareceria para o cliente na hora.
    const entrega = await s.banco.from('entregas').select('status').eq('galeria_id', galeriaId).maybeSingle();
    if (entrega.error && !semTabela(entrega.error)) throw new Recusa(500, entrega.error.message);
    if (entrega.data?.status === 'liberada') throw new Recusa(409, 'A entrega está no ar. Encerre antes de mover fotos para ela.');
    if (acao === 'drive_tratamento') {
      const r = await chamar<{ nome: string; fotos: number; outros: number; naEntrega: number }>('tratamento_ver', { pasta: pastaId });
      return { pasta_id: pastaId, tratamento: r };
    }
    const r = await chamar<{ movidas: number; jaNaEntrega: string[]; repetidas: string[]; outros: string[]; restam: number }>('mover', { pasta: pastaId });
    return { pasta_id: pastaId, mudanca: r };
  }

  const lerFotos = async () => {
    const r = await s.banco.from('fotos').select('id, arquivo, chave_r2').eq('galeria_id', galeriaId).limit(MAX_DA_GALERIA);
    exigir(r);
    return (r.data || []) as { id: string; arquivo: string; chave_r2: string }[];
  };

  if (acao === 'drive_separar') {
    const marcadas = await s.banco.from('selecoes').select('foto_id').eq('galeria_id', galeriaId).limit(MAX_DA_GALERIA);
    exigir(marcadas);
    const ids = new Set((marcadas.data || []).map((x: any) => x.foto_id));
    const nomes = (await lerFotos()).filter((f) => ids.has(f.id)).map((f) => f.arquivo);
    if (!nomes.length) throw new Recusa(409, 'Esta galeria não tem fotos marcadas como escolhidas.');
    const r = await chamar<{ copiadas: number; jaEstavam: number; naoAchadas: string[]; repetidas: string[]; restam: number }>('separar', { pasta: pastaId, nomes });
    return { pasta_id: pastaId, escolhidas: nomes.length, separacao: r };
  }

  if (acao === 'drive_refazer') {
    if (g.status === 'arquivada') throw new Recusa(409, 'Esta galeria está arquivada.');
    const todas = (await s.banco.from('fotos').select('id, arquivo, chave_r2, ordem').eq('galeria_id', galeriaId).order('ordem').limit(MAX_DA_GALERIA)).data as { id: string; arquivo: string; chave_r2: string }[] | null;
    const fotos = todas || [];
    if (!fotos.length) throw new Recusa(409, 'Esta galeria não tem fotos.');
    if (fotos.some((f) => f.chave_r2 === '')) throw new Recusa(409, 'O prazo de guarda desta galeria acabou: as fotos originais das prévias já não estão aqui.');
    const desde = Math.max(0, Number(corpo.desde) || 0);
    const lote = fotos.slice(desde, desde + FOTOS_POR_PASSO);
    const lista = await chamar<{ nome: string; fotos: { id: string; nome: string }[] }>('escolha_listar', { pasta: pastaId });
    const porNome = new Map<string, { id: string; nome: string }[]>();
    for (const f of lista.fotos) porNome.set(f.nome.toLowerCase(), [...(porNome.get(f.nome.toLowerCase()) || []), f]);
    const naoAchadas: string[] = [], repetidas: string[] = [], alvo: { foto: (typeof fotos)[number]; id: string }[] = [];
    for (const foto of lote) {
      const achadas = porNome.get(foto.arquivo.toLowerCase()) || [];
      if (!achadas.length) naoAchadas.push(foto.arquivo);
      else if (achadas.length > 1) repetidas.push(foto.arquivo);
      else alvo.push({ foto, id: achadas[0].id });
    }
    let refeitas = 0;
    if (alvo.length) {
      const copias = await chamar<{ id: string; grande: string; mini: string }[]>('escolha_miniaturas', { pasta: pastaId, ids: alvo.map((a) => a.id) });
      const gravarCopia = gravadorDeCopias(s);
      const marcar = s.marcar ?? marcarSelecao;
      const prontas = await Promise.all(alvo.map(async (a) => {
        const c = copias.find((x) => x.id === a.id);
        const original = Buffer.from(c?.grande || '', 'base64');
        if (!medidasJpeg(original)) throw new Recusa(502, `O Drive não devolveu uma imagem válida para ${a.foto.arquivo}.`);
        const grande = await marcar(original).catch(() => { throw new Recusa(502, `Não consegui preparar ${a.foto.arquivo}.`); });
        const medidas = medidasJpeg(grande);
        if (!medidas) throw new Recusa(502, `Não consegui preparar ${a.foto.arquivo}.`);
        return { foto: a.foto, grande, medidas };
      }));
      // Só a prévia grande troca (a miniatura nunca teve marca). O endereço da foto é o mesmo: o link do cliente não muda.
      await Promise.all(prontas.map((p) => gravarCopia(chaveFoto(galeriaId, 'p', p.foto.arquivo), p.grande)));
      for (const p of prontas) exigir(await s.banco.from('fotos').update(p.medidas).eq('id', p.foto.id));
      refeitas = prontas.length;
    }
    const proximo = desde + lote.length;
    return { pasta_id: pastaId, pasta_nome: lista.nome, total: fotos.length, refeitas, naoAchadas, repetidas, proximo: proximo < fotos.length ? proximo : null };
  }

  const atuais = await lerFotos();
  // Passados os 90 dias, a galeria não recebe fotos de novo: o registro antigo esconderia o arquivo novo.
  if (atuais.some((f) => f.chave_r2 === '')) throw new Recusa(409, 'O prazo de guarda desta galeria acabou. Para novas fotos, crie outra galeria.');
  const escolha = await chamar<{ nome: string; fotos: { id: string; nome: string }[] }>('escolha_listar', { pasta: pastaId });
  const jaTem = new Set(atuais.map((f) => f.arquivo.toLowerCase()));
  const vistos = new Set<string>(), repetidas: string[] = [], recusadas: string[] = [];
  const novas = escolha.fotos.filter((f) => {
    const nome = f.nome.toLowerCase();
    if (!nomeValido(f.nome)) { recusadas.push(f.nome); return false; }
    if (vistos.has(nome)) { repetidas.push(f.nome); return false; }
    vistos.add(nome);
    return !jaTem.has(nome);
  });
  if (atuais.length + novas.length > MAX_DA_GALERIA) {
    throw new Recusa(409, `A galeria aceita até ${MAX_DA_GALERIA} fotos e ficaria com ${atuais.length + novas.length}. Deixe na "Escolha" só as que o cliente vai ver.`);
  }
  const resposta = (importadas: number) => ({
    pasta_id: pastaId, pasta_nome: escolha.nome, naEscolha: escolha.fotos.length, importadas, faltam: novas.length - importadas, repetidas, recusadas,
  });
  const passo = novas.slice(0, FOTOS_POR_PASSO);
  if (!passo.length) return resposta(0);

  const copias = await chamar<{ id: string; grande: string; mini: string }[]>('escolha_miniaturas', { pasta: pastaId, ids: passo.map((f) => f.id) });
  const gravarCopia = gravadorDeCopias(s);
  // Confere todas e envia as cópias juntas; as linhas mantêm a ordem das fotos.
  const marcar = s.marcar ?? marcarSelecao;
  const prontas = await Promise.all(passo.map(async (foto) => {
    const c = copias.find((x) => x.id === foto.id);
    const original = Buffer.from(c?.grande || '', 'base64'), mini = Buffer.from(c?.mini || '', 'base64');
    if (!medidasJpeg(original) || !medidasJpeg(mini)) throw new Recusa(502, `O Drive não devolveu uma imagem válida para ${foto.nome}.`);
    // A prévia da seleção sai menor e com a marca d'água gravada; a miniatura (640 px) da grade fica como está.
    let grande: Buffer;
    try { grande = await marcar(original); }
    catch (e: any) { console.error('[marca]', e.message); throw new Recusa(502, `Não consegui aplicar a marca d'água em ${foto.nome}.`); }
    const medidas = medidasJpeg(grande);
    if (!medidas) throw new Recusa(502, `Não consegui aplicar a marca d'água em ${foto.nome}.`);
    return { foto, grande, mini, medidas };
  }));
  await Promise.all(prontas.flatMap((p) => [
    gravarCopia(chaveFoto(galeriaId, 'p', p.foto.nome), p.grande),
    gravarCopia(chaveFoto(galeriaId, 'm', p.foto.nome), p.mini),
  ]));
  const linhas: Record<string, unknown>[] = prontas.map((p, i) => ({
    galeria_id: galeriaId, arquivo: p.foto.nome, chave_r2: chaveFoto(galeriaId, 'p', p.foto.nome), ...p.medidas, ordem: atuais.length + i,
  }));
  // A foto só entra na galeria depois de as duas cópias estarem guardadas.
  exigir(await s.banco.from('fotos').upsert(linhas, { onConflict: 'galeria_id,arquivo', ignoreDuplicates: true }));
  if (!g.capa_foto_id) {
    const primeira = await s.banco.from('fotos').select('id').eq('galeria_id', galeriaId).order('ordem').limit(1).single();
    if (primeira.data) await s.banco.from('galerias').update({ capa_foto_id: primeira.data.id }).eq('id', galeriaId);
  }
  return resposta(linhas.length);
};
