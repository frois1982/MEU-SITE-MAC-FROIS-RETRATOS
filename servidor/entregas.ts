// Entrega das fotos tratadas: conversa com o programa do Google Drive e monta o que o cliente recebe.

export type ArquivoEntrega = {
  id: string; nome: string; tamanho: number; tipo: 'foto' | 'zip'; sala: string;
  largura?: number | null; altura?: number | null; previa?: boolean;
};
export type LinhaEntrega = {
  galeria_id: string; pasta_id: string; pasta_nome: string; arquivos: ArquivoEntrega[];
  status: 'preparando' | 'liberada' | 'encerrada';
  liberada_em: string | null; expira_em: string | null; apagar_em: string | null;
  /** Downloads do cliente. Ausentes se o banco ainda não tem as colunas (supabase/006_downloads.sql). */
  baixou_em?: string | null; baixou_ultimo?: string | null; baixadas?: string[] | null;
};

/**
 * Anota que o cliente iniciou o download de fotos (ou do ZIP, com o código "zip"). Só vale com o download no ar e
 * para códigos que pertencem à entrega. Nunca derruba a tela do cliente: sem as colunas, apenas não registra.
 */
export const registrarDownload = async (banco: any, galeriaId: string, pedidos: unknown, agora = Date.now()) => {
  const { data: linha, error } = await banco.from('entregas').select('*').eq('galeria_id', galeriaId).maybeSingle();
  if (error || !linha || linha.status !== 'liberada' || !linha.expira_em || !(agora < Date.parse(linha.expira_em))) return { registrado: 0 };
  if (!('baixadas' in linha)) return { registrado: 0 };
  const validos = new Set<string>(['zip', ...linha.arquivos.map((a: ArquivoEntrega) => a.id)]);
  const ids = (Array.isArray(pedidos) ? pedidos : []).filter((x): x is string => typeof x === 'string' && validos.has(x)).slice(0, 2000);
  if (!ids.length) return { registrado: 0 };
  const jaBaixadas = new Set<string>(Array.isArray(linha.baixadas) ? linha.baixadas : []);
  ids.forEach((id) => jaBaixadas.add(id));
  const agoraIso = new Date(agora).toISOString();
  const r = await banco.from('entregas').update({ baixadas: [...jaBaixadas], baixou_ultimo: agoraIso, baixou_em: linha.baixou_em || agoraIso }).eq('galeria_id', galeriaId);
  return { registrado: r.error ? 0 : ids.length };
};

export const idDrive = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{15,100}$/.test(v);

/** Cópia leve (para ver na tela) de uma foto entregue. Pelo código do Drive: nomes repetidos em salas diferentes não colidem. */
export const chaveEntrega = (galeriaId: string, tipo: 'p' | 'm', id: string) => `g/${galeriaId}/e/${tipo}/${id}.jpg`;
export const chavesDaEntrega = (galeriaId: string, arquivos: ArquivoEntrega[]) =>
  arquivos.filter((a) => a.tipo === 'foto').flatMap((a) => [chaveEntrega(galeriaId, 'p', a.id), chaveEntrega(galeriaId, 'm', a.id)]);

/** Download direto do original, sem login (testado no computador e no celular). */
export const linkDownload = (id: string) => `https://drive.usercontent.google.com/download?export=download&id=${encodeURIComponent(id)}`;

/** A tabela ainda não foi criada no banco (supabase/005_entregas.sql). */
export const semTabela = (e?: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /relation .*entregas.* does not exist|could not find the table .*entregas/i.test(e.message || ''));

const enderecoValido = (u: string) => /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u);
export const driveConfigurado = () => enderecoValido(process.env.ENTREGAS_URL || '') && (process.env.ENTREGAS_CHAVE || '').length >= 32;

/** Faz um pedido ao programa do Drive. A senha vai no corpo (nunca no endereço) e só para o script.google.com. */
export const pedirDrive = async <T = any>(acao: 'pastas' | 'criar_pasta' | 'escolha_listar' | 'escolha_miniaturas' | 'separar' | 'tratamento_ver' | 'mover' | 'conferir' | 'miniaturas' | 'zip' | 'liberar' | 'encerrar', dados: Record<string, unknown> = {}, buscar: typeof fetch = fetch): Promise<T> => {
  if (!driveConfigurado()) throw new Error('A ligação com o Google Drive ainda não está configurada.');
  let j: any;
  try {
    const r = await buscar(process.env.ENTREGAS_URL!, {
      method: 'POST',
      // text/plain: é como o Apps Script recebe o corpo sem complicação.
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...dados, acao, chave: process.env.ENTREGAS_CHAVE }),
      redirect: 'follow',
      // Um passo do ZIP com fotos grandes chegou a passar de 55 s no Drive real.
      signal: AbortSignal.timeout(acao === 'zip' ? 150_000 : 55_000),
    });
    j = JSON.parse(await r.text());
  } catch (e: any) {
    console.error('[drive]', acao, e.message);
    throw new Error('Não consegui falar com o Google Drive. Tente de novo em instantes.');
  }
  if (!j?.ok) throw new Error(String(j?.erro || 'O Google Drive recusou o pedido.'));
  return j.dados as T;
};

/** Cria (ou reencontra) a pasta do cliente no Drive. Nunca atrapalha o cadastro: se falhar, só registra. */
export const criarPastaDoCliente = async (nome: string, drive: typeof pedirDrive = pedirDrive, configurado = driveConfigurado) => {
  if (!configurado()) return;
  try { await drive('criar_pasta', { nome }); }
  catch (e: any) { console.error('[drive] pasta do cliente', e.message); }
};

/** Largura e altura de um JPEG, lidas do cabeçalho. null = não é um JPEG que dê para ler. */
export const medidasJpeg = (b: Uint8Array) => {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 8 < b.length;) {
    if (b[i] !== 0xff) return null;
    const marca = b[i + 1];
    if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
      return { altura: (b[i + 5] << 8) | b[i + 6], largura: (b[i + 7] << 8) | b[i + 8] };
    }
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
};

/**
 * A cópia de exibição sempre em JPG. Há arquivo chamado ".jpg" que por dentro é WebP ou PNG (foto salva de aplicativo),
 * e o Drive devolve a cópia no formato de dentro. null = não é uma imagem.
 */
export const emJpeg = async (dados: Buffer): Promise<Buffer | null> => {
  if (medidasJpeg(dados)) return dados;
  try {
    const { default: sharp } = await import('sharp');
    return await sharp(dados).rotate().flatten({ background: '#000' }).jpeg({ quality: 86 }).toBuffer();
  } catch { return null; }
};

/** Quadro mostrado ao cliente quando a foto ficou sem cópia de exibição: o download do original funciona igual. */
export const SEM_PREVIA = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="100%" height="100%" fill="#18181b"/><g fill="#d4d4d8" font-family="sans-serif" font-size="40" text-anchor="middle"><text x="400" y="480">Sem prévia</text><text x="400" y="545">Baixe para ver a foto</text></g></svg>')}`;

/** Nomes de foto repetidos na mesma entrega impedem casar cada cópia com o original. */
export const nomesRepetidos = (arquivos: ArquivoEntrega[]) => {
  const vistos = new Set<string>(), repetidos = new Set<string>();
  for (const a of arquivos) {
    if (a.tipo !== 'foto') continue;
    const nome = a.nome.toLowerCase();
    if (vistos.has(nome)) repetidos.add(a.nome);
    vistos.add(nome);
  }
  return [...repetidos];
};

/** Junta a lista atual do Drive com o que já se sabia (cópias enviadas). Arquivo trocado precisa de cópia nova. */
export const juntarArquivos = (doDrive: ArquivoEntrega[], antigos: ArquivoEntrega[]): ArquivoEntrega[] => {
  const antes = new Map(antigos.map((a) => [a.id, a]));
  return doDrive.filter((a) => idDrive(a.id)).map((a) => {
    const base: ArquivoEntrega = {
      id: a.id, nome: String(a.nome), tamanho: Number(a.tamanho) || 0, tipo: a.tipo === 'zip' ? 'zip' : 'foto', sala: String(a.sala || ''),
    };
    const v = antes.get(a.id);
    return v?.previa && v.tamanho === base.tamanho ? { ...base, previa: true, largura: v.largura, altura: v.altura } : base;
  });
};

/**
 * Prévia da seleção já apagada pela limpeza dos 90 dias: o registro da foto fica (nome e escolha do cliente), com
 * o caminho do arquivo em branco.
 */
export const fotoApagada = (f: { chave_r2?: string | null }) => f.chave_r2 === '';

/** O que o painel mostra no lugar de uma prévia apagada. */
export const MINI_APAGADA = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="100%" height="100%" fill="#18181b"/><g fill="#a1a1aa" font-family="sans-serif" font-size="26" text-anchor="middle"><text x="200" y="240">Prévia apagada</text><text x="200" y="278">(90 dias)</text></g></svg>')}`;

/** Passados os 90 dias da entrega final, os arquivos não podem mais ficar guardados (Política de Privacidade). */
export const guardaVencida = (linha: Pick<LinhaEntrega, 'apagar_em'> | null | undefined, agora = Date.now()) =>
  !!linha?.apagar_em && Date.parse(linha.apagar_em) <= agora;

/** O que falta para poder liberar (texto para o painel); null = pronto. */
export const impedimento = (arquivos: ArquivoEntrega[]) => {
  const fotos = arquivos.filter((a) => a.tipo === 'foto');
  if (!fotos.length) return 'A pasta não tem fotos .jpg.';
  const repetidos = nomesRepetidos(arquivos);
  if (repetidos.length) return `Há fotos com o mesmo nome na pasta: ${repetidos.slice(0, 5).join(', ')}.`;
  const faltam = fotos.filter((a) => !a.previa).length;
  if (faltam) return faltam === 1 ? 'Falta enviar a cópia de exibição de 1 foto.' : `Faltam as cópias de exibição de ${faltam} fotos.`;
  return null;
};

/**
 * O que vai para a tela do cliente. Vencido o prazo, NENHUM código de arquivo sai do servidor.
 * null = ainda não há entrega pelo site.
 */
export const entregaDoCliente = async (
  linha: LinhaEntrega | null | undefined,
  linkLeitura: (chave: string) => Promise<string>,
  agora = Date.now(),
) => {
  if (!linha || linha.status === 'preparando') return null;
  if (linha.status !== 'liberada' || !linha.expira_em || !(agora < Date.parse(linha.expira_em))) return { encerrada: true as const };
  const fotos = await Promise.all(linha.arquivos.filter((a) => a.tipo === 'foto').map(async (a) => ({
    id: a.id, nome: a.nome, sala: a.sala, baixar: linkDownload(a.id),
    grande: a.previa ? await linkLeitura(chaveEntrega(linha.galeria_id, 'p', a.id)) : SEM_PREVIA,
    mini: a.previa ? await linkLeitura(chaveEntrega(linha.galeria_id, 'm', a.id)) : SEM_PREVIA,
  })));
  return {
    encerrada: false as const, liberadaEm: linha.liberada_em, ate: linha.expira_em, apagarEm: linha.apagar_em, fotos,
    zips: linha.arquivos.filter((a) => a.tipo === 'zip').map((a) => ({ nome: a.nome, tamanho: a.tamanho, url: linkDownload(a.id) })),
  };
};
