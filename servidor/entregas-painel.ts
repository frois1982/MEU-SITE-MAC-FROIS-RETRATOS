// Ações da Entrega no painel (/api/estudio). Só chegam aqui com a sessão do Mac já conferida.
import {
  chaveEntrega, chavesDaEntrega, driveConfigurado, guardaVencida, idDrive, impedimento, juntarArquivos, pedirDrive, semTabela, medidasJpeg, emJpeg,
  type ArquivoEntrega, type LinhaEntrega,
} from './entregas.js';
import { chaveFoto } from './base.js';
import type { enviarEmailEntrega } from './email.js';

export const FALTA_BANCO = 'Falta atualizar o banco: rode o arquivo supabase/005_entregas.sql no Supabase.';

/** Dependências de fora (banco, armazenamento, Drive): entram por aqui para poderem ser simuladas nos testes. */
export type Servicos = {
  banco: any;
  linkEnvio: (chave: string, tipo: string) => Promise<string>;
  linkLeitura: (chave: string, segundos?: number) => Promise<string>;
  /** E-mail da entrega e o endereço do site (só no envio por e-mail). */
  email?: { configurado: () => boolean; estudio: () => string; enviar: typeof enviarEmailEntrega };
  origem?: string;
  apagarArquivos: (chaves: string[]) => Promise<void>;
  drive?: typeof pedirDrive;
  configurado?: () => boolean;
  /** Grava um arquivo no armazenamento a partir do servidor (nos testes, é simulado). */
  gravarCopia?: (chave: string, dados: Uint8Array) => Promise<void>;
  /** Marca d'água e redução da prévia da seleção (nos testes, é simulada; no site, vale marcarSelecao). */
  marcar?: (jpg: Buffer) => Promise<Buffer>;
};

const FIM_DA_GUARDA = 'O prazo de guarda desta entrega acabou: as cópias são apagadas e não dá para reabrir.';

export class Recusa extends Error {
  constructor(public status: number, mensagem: string) { super(mensagem); }
}

/** Como o servidor grava uma cópia no armazenamento. Falha passageira (visto no teste real: erro 500) é tentada de novo. */
export const gravadorDeCopias = (s: Servicos, buscar: typeof fetch = fetch, pausa = 800) => s.gravarCopia ?? (async (chave: string, dados: Uint8Array) => {
  for (let vez = 1; ; vez++) {
    let status = 0;
    try {
      const r = await buscar(await s.linkEnvio(chave, 'image/jpeg'), { method: 'PUT', body: dados as any, headers: { 'content-type': 'image/jpeg' } });
      if (r.ok) return;
      status = r.status;
    } catch (e: any) { console.error('[copia]', e.message); }
    // Recusa de verdade (endereço, permissão) não muda tentando de novo.
    const passageira = !status || status >= 500 || status === 429;
    if (!passageira || vez >= 4) throw new Recusa(502, `Não consegui guardar uma cópia (${status || 'sem resposta'}). Toque de novo para continuar.`);
    await new Promise((ok) => setTimeout(ok, pausa * vez));
  }
});

const ler = async (banco: any, galeriaId: string): Promise<LinhaEntrega | null> => {
  const { data, error } = await banco.from('entregas').select('*').eq('galeria_id', galeriaId).maybeSingle();
  if (semTabela(error)) throw new Recusa(409, FALTA_BANCO);
  if (error) throw new Recusa(500, error.message);
  return data;
};
const gravar = async (consulta: any) => {
  const { error } = await consulta;
  if (semTabela(error)) throw new Recusa(409, FALTA_BANCO);
  if (error?.code === '23505') throw new Recusa(409, 'Essa pasta do Drive já está ligada a outra galeria.');
  if (error) throw new Recusa(500, error.message);
};

/** O que o painel mostra: a entrega guardada, com miniaturas das cópias já enviadas. */
const resumo = async (s: Servicos, linha: LinhaEntrega | null) => {
  if (!linha) return null;
  const fotos = linha.arquivos.filter((a) => a.tipo === 'foto');
  return {
    ...linha, guardaVencida: guardaVencida(linha), impedimento: impedimento(linha.arquivos),
    soPrevias: !!impedimento(linha.arquivos) && !impedimento(linha.arquivos.map((a) => ({ ...a, previa: true }))),
    amostras: await Promise.all(fotos.filter((a) => a.previa).slice(0, 12).map((a) => s.linkLeitura(chaveEntrega(linha.galeria_id, 'm', a.id)))),
  };
};

export const acaoEntrega = async (acao: string, galeriaId: string, corpo: any, s: Servicos) => {
  const drive = s.drive ?? pedirDrive;
  const configurado = (s.configurado ?? driveConfigurado)();
  const chamar = async <T>(nome: Parameters<typeof pedirDrive>[0], dados?: Record<string, unknown>): Promise<T> => {
    try { return await drive<T>(nome, dados); }
    catch (e: any) { throw new Recusa(502, e.message); }
  };

  if (acao === 'entrega_ver') {
    try { return { configurado, entrega: await resumo(s, await ler(s.banco, galeriaId)) }; }
    catch (e: any) {
      if (e instanceof Recusa && e.message === FALTA_BANCO) return { configurado, faltaBanco: true, entrega: null };
      throw e;
    }
  }

  const { data: g } = await s.banco.from('galerias')
    .select('id, status, cliente_nome, cliente_email, titulo, slug, codigo_acesso').eq('id', galeriaId).single();
  if (!g) throw new Recusa(404, 'Galeria não encontrada.');
  const linha = await ler(s.banco, galeriaId);

  // O e-mail das fotos prontas: para o cliente, uma cópia para o Mac, ou os dois. Só com o download aberto.
  if (acao === 'entrega_email') {
    if (!linha || linha.status !== 'liberada' || !linha.expira_em || Date.parse(linha.expira_em) <= Date.now()) {
      throw new Recusa(409, 'Libere o download antes de enviar o e-mail.');
    }
    if (g.status === 'arquivada') throw new Recusa(409, 'A galeria está arquivada: o cliente não consegue abrir.');
    const querCliente = corpo.para_cliente === true, querCopia = corpo.para_mim === true;
    if (!querCliente && !querCopia) throw new Recusa(400, 'Marque quem recebe o e-mail.');
    const email = s.email;
    if (!email?.configurado()) throw new Recusa(503, 'O envio de e-mail não está configurado neste servidor.');
    const link = `${s.origem}/galeria/${g.slug}${g.codigo_acesso ? `?acesso=${g.codigo_acesso}` : ''}`;
    const amostra = linha.arquivos.find((a) => a.tipo === 'foto' && a.previa);
    const capa = amostra ? await s.linkLeitura(chaveEntrega(galeriaId, 'm', amostra.id), 7 * 24 * 3600) : null;
    const mandar = async (para: string, copia: boolean) => {
      try {
        await email.enviar({ para, copia, nome: g.cliente_nome, titulo: g.titulo, link, codigo: g.codigo_acesso, ate: linha.expira_em!, capa });
        return 'enviado';
      } catch (e: any) { return `falhou: ${e.message}`; }
    };
    return {
      email: !querCliente ? 'nao_pedido' : !g.cliente_email ? 'sem_email' : await mandar(g.cliente_email, false),
      copia: querCopia ? await mandar(email.estudio(), true) : 'nao_pedido',
    };
  }
  if (!configurado) throw new Recusa(503, 'A ligação com o Google Drive ainda não está configurada.');

  if (acao === 'entrega_pastas') return { pastas: await chamar('pastas') };

  // Para o cliente que ainda não tem pasta (cadastrado antes, ou se a criação automática falhou).
  if (acao === 'entrega_criar_pasta') {
    const nova = await chamar<{ id: string; nome: string }>('criar_pasta', { nome: g.cliente_nome });
    return { escolhida: nova.id, pastas: await chamar('pastas') };
  }

  // Liga a galeria a uma pasta do Drive (ou relê a pasta, depois de trocar arquivos).
  if (acao === 'entrega_pasta') {
    const pasta = String(corpo.pasta_id || '');
    if (!idDrive(pasta)) throw new Recusa(400, 'Escolha a pasta.');
    if (linha?.status === 'liberada') throw new Recusa(409, 'Encerre a entrega atual antes de mexer na pasta.');
    // Reler a mesma pasta não zera a contagem dos 90 dias; outra pasta é outra entrega.
    const mesma = linha?.pasta_id === pasta ? linha : null;
    if (guardaVencida(mesma)) throw new Recusa(409, FIM_DA_GUARDA);
    const d = await chamar<{ id: string; nome: string; arquivos: ArquivoEntrega[] }>('conferir', { pasta });
    const arquivos = juntarArquivos(d.arquivos, linha?.arquivos || []);
    const nova = {
      galeria_id: galeriaId, pasta_id: pasta, pasta_nome: d.nome, arquivos,
      status: 'preparando' as const, liberada_em: mesma?.liberada_em ?? null, expira_em: null, apagar_em: mesma?.apagar_em ?? null,
    };
    await gravar(s.banco.from('entregas').upsert(nova, { onConflict: 'galeria_id' }));
    // Cópias de fotos que saíram da lista não servem mais.
    const ficam = new Set(arquivos.map((a) => a.id));
    const sobras = chavesDaEntrega(galeriaId, (linha?.arquivos || []).filter((a) => !ficam.has(a.id)));
    if (sobras.length) await s.apagarArquivos(sobras).catch((e) => console.error('[entrega] cópias antigas', e.message));
    return { entrega: await resumo(s, nova) };
  }

  if (!linha) throw new Recusa(409, 'Escolha primeiro a pasta do Drive.');
  if (['entrega_assinar', 'entrega_previas', 'entrega_liberar'].includes(acao) && guardaVencida(linha)) throw new Recusa(409, FIM_DA_GUARDA);
  const fotosPorId = new Map(linha.arquivos.filter((a) => a.tipo === 'foto').map((a) => [a.id, a]));

  // "Buscar as fotos no Drive": as cópias de exibição vêm do próprio Drive, sem o Mac enviar nada.
  if (acao === 'entrega_copias') {
    if (linha.status === 'liberada') throw new Recusa(409, 'Encerre a entrega atual antes de mexer na pasta.');
    if (guardaVencida(linha)) throw new Recusa(409, FIM_DA_GUARDA);
    // "pular": fotos que já falharam nesta rodada, para uma foto com problema não travar as outras.
    const pular = new Set<string>(Array.isArray(corpo.pular) ? corpo.pular.map(String) : []);
    const pendentes = () => [...fotosPorId.values()].filter((a) => !a.previa && !pular.has(a.id));
    const falta = pendentes().slice(0, 6);
    const falhas: { id: string; nome: string; motivo: string }[] = [];
    if (falta.length) {
      const copias = await chamar<{ id: string; grande: string; mini: string }[]>('miniaturas', { pasta: linha.pasta_id, ids: falta.map((a) => a.id) });
      const gravarCopia = gravadorDeCopias(s);
      await Promise.all(copias.map(async (c) => {
        const foto = fotosPorId.get(c.id);
        if (!foto) return;
        try {
          const grande = await emJpeg(Buffer.from(c.grande, 'base64')), mini = await emJpeg(Buffer.from(c.mini, 'base64'));
          const medidas = grande && medidasJpeg(grande);
          if (!grande || !mini || !medidas) throw new Error('O Drive não devolveu uma imagem válida.');
          await Promise.all([gravarCopia(chaveEntrega(galeriaId, 'p', c.id), grande), gravarCopia(chaveEntrega(galeriaId, 'm', c.id), mini)]);
          Object.assign(foto, { previa: true, ...medidas });
        } catch (e: any) {
          console.error('[entrega] cópia', foto.nome, e.message);
          falhas.push({ id: c.id, nome: foto.nome, motivo: e.message });
          pular.add(c.id);
        }
      }));
      await gravar(s.banco.from('entregas').update({ arquivos: linha.arquivos }).eq('galeria_id', galeriaId));
    }
    return { entrega: await resumo(s, linha), faltam: pendentes().length, falhas };
  }

  // Um passo do ZIP. Quando fica pronto, a pasta é relida para ele entrar na entrega.
  if (acao === 'entrega_zip') {
    if (linha.status === 'liberada') throw new Recusa(409, 'Encerre a entrega atual antes de mexer na pasta.');
    if (guardaVencida(linha)) throw new Recusa(409, FIM_DA_GUARDA);
    const z = await chamar<{ pronto: boolean; enviado: number; total: number }>('zip', { pasta: linha.pasta_id });
    if (!z.pronto) return { zip: z };
    const d = await chamar<{ arquivos: ArquivoEntrega[] }>('conferir', { pasta: linha.pasta_id });
    const arquivos = juntarArquivos(d.arquivos, linha.arquivos);
    await gravar(s.banco.from('entregas').update({ arquivos }).eq('galeria_id', galeriaId));
    return { zip: z, entrega: await resumo(s, { ...linha, arquivos }) };
  }

  if (acao === 'entrega_assinar') {
    const ids: unknown[] = Array.isArray(corpo.ids) ? corpo.ids : [];
    if (!ids.length || ids.length > 60 || !ids.every((i) => typeof i === 'string' && fotosPorId.has(i))) throw new Recusa(400, 'Lista de fotos inválida.');
    return {
      links: await Promise.all((ids as string[]).map(async (id) => ({
        id,
        previa: await s.linkEnvio(chaveEntrega(galeriaId, 'p', id), 'image/jpeg'),
        mini: await s.linkEnvio(chaveEntrega(galeriaId, 'm', id), 'image/jpeg'),
      }))),
    };
  }

  if (acao === 'entrega_previas') {
    const fotos: any[] = Array.isArray(corpo.fotos) ? corpo.fotos : [];
    if (!fotos.length || !fotos.every((f) => fotosPorId.has(String(f?.id)))) throw new Recusa(400, 'Lista de fotos inválida.');
    for (const f of fotos) Object.assign(fotosPorId.get(f.id)!, { previa: true, largura: Number(f.largura) || null, altura: Number(f.altura) || null });
    await gravar(s.banco.from('entregas').update({ arquivos: linha.arquivos }).eq('galeria_id', galeriaId));
    return { entrega: await resumo(s, linha) };
  }

  if (acao === 'entrega_liberar') {
    const dias = Number(corpo.dias);
    if (!Number.isInteger(dias) || dias < 1 || dias > 15) throw new Recusa(400, 'O prazo de download vai de 1 a 15 dias.');
    if (g.status === 'rascunho' || g.status === 'arquivada') throw new Recusa(409, 'O cliente não consegue abrir esta galeria. Libere ou desarquive primeiro.');
    // Relê a pasta na hora: o que o cliente baixa precisa ser o que está sendo mostrado.
    const d = await chamar<{ arquivos: ArquivoEntrega[] }>('conferir', { pasta: linha.pasta_id });
    const arquivos = juntarArquivos(d.arquivos, linha.arquivos);
    // Sem a cópia de exibição o download continua funcionando: o Mac pode liberar assim mesmo, se confirmar.
    const falta = impedimento(corpo.mesmo_assim === true ? arquivos.map((a) => ({ ...a, previa: true })) : arquivos);
    if (falta) {
      if (linha.status !== 'liberada') await gravar(s.banco.from('entregas').update({ arquivos }).eq('galeria_id', galeriaId));
      throw new Recusa(409, `${falta} Releia a pasta e confira.`);
    }
    const r = await chamar<{ liberadaEm: number; ate: number; apagarEm: number }>('liberar', { pasta: linha.pasta_id, dias });
    const campos = {
      arquivos, status: 'liberada' as const, liberada_em: new Date(r.liberadaEm).toISOString(),
      expira_em: new Date(r.ate).toISOString(), apagar_em: new Date(r.apagarEm).toISOString(),
    };
    await gravar(s.banco.from('entregas').update(campos).eq('galeria_id', galeriaId));
    await gravar(s.banco.from('galerias').update({ status: 'entregue' }).eq('id', galeriaId));
    return { entrega: await resumo(s, { ...linha, ...campos }) };
  }

  if (acao === 'entrega_encerrar') {
    await chamar('encerrar', { pasta: linha.pasta_id });
    await gravar(s.banco.from('entregas').update({ status: 'encerrada' }).eq('galeria_id', galeriaId));
    return { entrega: await resumo(s, { ...linha, status: 'encerrada' }) };
  }

  throw new Recusa(400, 'Ação desconhecida.');
};

export type Situacao = 'falta' | 'aberta' | 'encerrada' | 'fim';

/**
 * Onde a galeria aparece na aba Entregas. null = ainda não chegou na fase de entrega.
 * falta: o cliente já escolheu (ou a pasta já está ligada) e o download não foi liberado.
 * aberta: download no ar. encerrada: download fechado, arquivos guardados. fim: passou o prazo de guarda.
 */
export const situacaoEntrega = (
  statusGaleria: string, linha: Pick<LinhaEntrega, 'status' | 'expira_em' | 'apagar_em'> | undefined, agora = Date.now(),
): Situacao | null => {
  if (linha && guardaVencida(linha, agora)) return 'fim';
  if (linha?.status === 'liberada') return linha.expira_em && agora < Date.parse(linha.expira_em) ? 'aberta' : 'encerrada';
  if (linha?.status === 'encerrada') return 'encerrada';
  if (linha) return 'falta';
  if (statusGaleria === 'entregue') return 'encerrada'; // entregue por fora do site
  return statusGaleria === 'selecao_finalizada' ? 'falta' : null;
};

/** A aba Entregas do painel. Apenas lê: nada é alterado. */
export const listarEntregas = async (banco: any, agora = Date.now()) => {
  const colunas = 'galeria_id, pasta_nome, arquivos, status, liberada_em, expira_em, apagar_em';
  const [g, comDownloads] = await Promise.all([
    banco.from('galerias').select('id, cliente_nome, titulo, status, criada_em, capa_foto_id, cliente_whatsapp').order('criada_em', { ascending: false }),
    banco.from('entregas').select(`${colunas}, baixou_em, baixou_ultimo, baixadas`),
  ]);
  // Sem as colunas de download (supabase/006_downloads.sql ainda não aplicado) a lista continua funcionando, sem os downloads.
  const e = comDownloads.error && !semTabela(comDownloads.error) ? await banco.from('entregas').select(colunas) : comDownloads;
  if (g.error) throw new Error(g.error.message);
  if (e.error && !semTabela(e.error)) throw new Error(e.error.message);
  const porGaleria = new Map<string, LinhaEntrega>((e.data || []).map((l: LinhaEntrega) => [l.galeria_id, l]));
  return (g.data || []).flatMap((x: any) => {
    const l = porGaleria.get(x.id);
    const situacao = situacaoEntrega(x.status, l, agora);
    if (!situacao) return [];
    return [{
      ...x, situacao,
      pasta: l?.pasta_nome ?? null, fotos: l ? l.arquivos.filter((a) => a.tipo === 'foto').length : null,
      liberada_em: l?.liberada_em ?? null, expira_em: l?.expira_em ?? null, apagar_em: l?.apagar_em ?? null,
      baixou_em: l?.baixou_em ?? null, baixou_ultimo: l?.baixou_ultimo ?? null, baixadas: l?.baixadas?.length ?? 0,
    }];
  });
};

/** Das galerias informadas, quais ainda têm prévias da seleção guardadas. */
const comPrevias = async (banco: any, ids: string[]) => {
  const achadas = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await banco.from('fotos').select('galeria_id').in('galeria_id', ids.slice(i, i + 100)).neq('chave_r2', '').limit(1000);
    if (error) throw new Error(error.message);
    for (const f of data || []) achadas.add(f.galeria_id);
  }
  return achadas;
};

/** Apaga as prévias da seleção, em lotes. Cada lote só é marcado depois de os arquivos saírem do armazenamento. */
const apagarPrevias = async (s: Pick<Servicos, 'banco' | 'apagarArquivos'>, galeriaId: string) => {
  for (let lote = 0; lote < 100; lote++) {
    const { data, error } = await s.banco.from('fotos').select('id, arquivo').eq('galeria_id', galeriaId).neq('chave_r2', '').limit(200);
    if (error) throw new Error(error.message);
    if (!data?.length) return;
    await s.apagarArquivos(data.flatMap((f: any) => [chaveFoto(galeriaId, 'p', f.arquivo), chaveFoto(galeriaId, 'm', f.arquivo)]));
    const r = await s.banco.from('fotos').update({ chave_r2: '' }).in('id', data.map((f: any) => f.id));
    if (r.error) throw new Error(r.error.message);
  }
  throw new Error('Ainda restam prévias da seleção.');
};

/**
 * Roda uma vez por dia (/api/limpeza): nas entregas que passaram dos 90 dias, apaga as cópias de exibição e as
 * prévias da seleção. Os nomes das fotos e as escolhas do cliente ficam no banco. Os originais do Drive são tratados
 * pelo programa do Google. Se a remoção falhar, a limpeza tenta de novo no dia seguinte.
 */
export const limparVencidas = async (s: Pick<Servicos, 'banco' | 'apagarArquivos'>, agora = Date.now()) => {
  // As vencidas há menos tempo vêm primeiro: o banco devolve no máximo 1000 linhas por consulta.
  const { data, error } = await s.banco.from('entregas').select('*')
    .lte('apagar_em', new Date(agora).toISOString()).order('apagar_em', { ascending: false });
  if (semTabela(error)) return { limpas: 0, falhas: 0 };
  if (error) throw new Error(error.message);
  // Confere a data de novo antes de apagar: nada é removido sem prazo vencido.
  const vencidas = ((data || []) as LinhaEntrega[]).filter((l) => guardaVencida(l, agora));
  const comSelecao = await comPrevias(s.banco, vencidas.map((l) => l.galeria_id));
  let limpas = 0, falhas = 0;
  for (const linha of vencidas) {
    const copias = linha.arquivos.some((a) => a.previa);
    if (!copias && !comSelecao.has(linha.galeria_id)) continue;
    try {
      if (copias) await s.apagarArquivos(chavesDaEntrega(linha.galeria_id, linha.arquivos));
      if (comSelecao.has(linha.galeria_id)) await apagarPrevias(s, linha.galeria_id);
      const arquivos = linha.arquivos.map(({ previa, largura, altura, ...resto }) => resto);
      const r = await s.banco.from('entregas').update({ arquivos, status: 'encerrada' }).eq('galeria_id', linha.galeria_id);
      if (r.error) throw new Error(r.error.message);
      limpas++;
    } catch (e: any) {
      falhas++;
      console.error('[limpeza]', linha.galeria_id, e.message);
    }
  }
  return { limpas, falhas };
};

/**
 * Antes de apagar uma galeria: fecha o acesso no Drive (se estiver aberto) e devolve as cópias a remover.
 * Sem conseguir fechar, a galeria não é apagada, para não sobrar pasta aberta sem registro no site.
 */
export const aoApagarGaleria = async (galeriaId: string, s: Servicos) => {
  const { data: linha, error } = await s.banco.from('entregas').select('*').eq('galeria_id', galeriaId).maybeSingle();
  if (semTabela(error)) return [];
  if (error) throw new Recusa(500, error.message);
  if (!linha) return [];
  if (linha.status === 'liberada') {
    try { await (s.drive ?? pedirDrive)('encerrar', { pasta: linha.pasta_id }); }
    catch (e: any) {
      // Pasta já na lixeira (ou que não existe mais): não há o que fechar no Drive, e a galeria pode ser apagada.
      if (!/lixeira|n[ãa]o encontr|not found|n[ãa]o existe/i.test(String(e.message))) throw new Recusa(502, `Não consegui fechar a entrega no Drive. ${e.message}`);
    }
  }
  return chavesDaEntrega(galeriaId, linha.arquivos || []);
};
