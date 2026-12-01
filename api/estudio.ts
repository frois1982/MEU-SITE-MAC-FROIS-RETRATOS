// API do painel /estudio (só o Mac). Uma função só, com ?acao=..., para não gastar o limite de funções da Vercel.
import {
  db, linkLeitura, linkEnvio, apagarArquivos, chaveFoto, criarSessao, lerSessao, cookie,
  hashSenha, iguaisSeguro, erro,
} from '../servidor/base.js';
import { enviarEmailGaleria, enviarEmailEntrega, emailConfigurado, emailEstudio } from '../servidor/email.js';
import { registrarEscolha, EscolhaRecusada } from '../servidor/escolha.js';
import { sincronizarCobranca, descartarCobranca } from '../servidor/pagamentos.js';
import { asaasConfigurado } from '../servidor/asaas.js';
import { acharCliente, clienteDaGaleria, dadosCliente } from '../servidor/clientes.js';
import { atualizarGaleriasDoCliente } from '../servidor/propagar.js';
import { randomBytes } from 'node:crypto';
import { acaoEntrega, aoApagarGaleria, listarEntregas, Recusa } from '../servidor/entregas-painel.js';
import { fotoApagada, MINI_APAGADA, criarPastaDoCliente } from '../servidor/entregas.js';
import { acaoDrive } from '../servidor/escolha-drive.js';

export const config = { runtime: 'nodejs' };

const COOKIE = 'estudio';
const HORAS = 12;

const PRAZOS_ENTREGA = [5, 10, 15];
const semColunaEntrega = (e: { message?: string }) => /entrega_dias/.test(e.message || '');

const slugDe = (nome: string) =>
  nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) +
  '-' + Math.random().toString(36).slice(2, 7);

// Senha curta e fácil de digitar (sem letras/números que se confundem: 0/O, 1/I/L).
const gerarCodigo = () => {
  const alfabeto = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join('');
};

const origemSite = (req: any) => {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0];
  return `${proto}://${host}`;
};

const arquivoValido =(n: unknown): n is string => typeof n === 'string' && /^[^/\\]{1,180}\.(jpe?g|png|webp)$/i.test(n);

/** Acrescenta a miniatura da capa de cada galeria. Se falhar, a lista aparece sem as fotinhos. */
const comCapas = async <T extends { id: string; capa_foto_id?: string | null }>(galerias: T[]): Promise<(T & { capa: string | null })[]> => {
  const ids = galerias.map((g) => g.capa_foto_id).filter(Boolean) as string[];
  const { data } = ids.length ? await db().from('fotos').select('id, galeria_id, arquivo, chave_r2').in('id', ids) : { data: [] as any[] };
  return Promise.all(galerias.map(async (g) => {
    const f = (data || []).find((x: any) => x.id === g.capa_foto_id);
    const capa = f && !fotoApagada(f) ? await linkLeitura(chaveFoto(g.id, 'm', f.arquivo)).catch(() => null) : null;
    return { ...g, capa };
  }));
};

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  const acao = String(req.query.acao || '');
  const corpo = (req.body && typeof req.body === 'object') ? req.body : {};

  // ——— Entrar / sair ———
  if (acao === 'entrar') {
    if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
    const senha = String(corpo.senha || '');
    const certa = process.env.ESTUDIO_SENHA || '';
    if (certa.length < 10) return erro(res, 500, 'Defina ESTUDIO_SENHA (mínimo 10 caracteres) na configuração.');
    await new Promise((r) => setTimeout(r, 400)); // freia tentativas em série
    if (!iguaisSeguro(senha, certa)) return erro(res, 401, 'Senha incorreta.');
    res.setHeader('Set-Cookie', cookie(COOKIE, criarSessao({ papel: 'estudio' }, HORAS), HORAS, req));
    return res.status(200).json({ ok: true });
  }
  if (acao === 'sair') {
    res.setHeader('Set-Cookie', cookie(COOKIE, '', 0, req));
    return res.status(200).json({ ok: true });
  }

  // ——— Daqui para baixo, só com sessão válida ———
  const sessao = lerSessao(req.cookies?.[COOKIE]);
  if (sessao?.papel !== 'estudio') return erro(res, 401, 'Entre no painel.');
  if (acao === 'eu') return res.status(200).json({ ok: true });

  const banco = db();

  if (acao === 'listar') {
    const { data, error } = await banco
      .from('galerias')
      .select('id, slug, cliente_nome, titulo, data_sessao, prazo, fotos_contratadas, status, criada_em, capa_foto_id, fotos!fotos_galeria_id_fkey(count), selecoes(count), pedidos(status, total)')
      .order('criada_em', { ascending: false });
    if (error) return erro(res, 500, error.message);
    return res.status(200).json({ galerias: await comCapas(data || []) });
  }

  if (acao === 'criar') {
    if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
    const nome = String(corpo.cliente_nome || '').trim();
    if (!nome) return erro(res, 400, 'Informe o nome do cliente.');
    const registro: Record<string, unknown> = {
      slug: slugDe(nome),
      cliente_nome: nome,
      cliente_email: corpo.cliente_email || null,
      cliente_whatsapp: corpo.cliente_whatsapp || null,
      titulo: String(corpo.titulo || `Retratos ${nome}`).trim(),
      data_sessao: corpo.data_sessao || null,
      prazo: corpo.prazo || null,
      fotos_contratadas: Math.max(0, Number(corpo.fotos_contratadas) || 10),
    };
    if (corpo.senha) registro.senha_hash = hashSenha(String(corpo.senha));
    if (PRAZOS_ENTREGA.includes(Number(corpo.entrega_dias))) registro.entrega_dias = Number(corpo.entrega_dias);
    let { data, error } = await banco.from('galerias').insert(registro).select('id, slug').single();
    // Banco ainda sem a coluna do prazo de entrega (supabase/004): cria a galeria assim mesmo.
    if (error && semColunaEntrega(error)) {
      delete registro.entrega_dias;
      ({ data, error } = await banco.from('galerias').insert(registro).select('id, slug').single());
    }
    if (error) return erro(res, 500, error.message);
    // Toda galeria nova entra no cadastro de clientes. Se isso falhar, a galeria continua criada.
    try {
      const clienteId = await clienteDaGaleria(String(corpo.cliente_id || ''), { nome, email: corpo.cliente_email, whatsapp: corpo.cliente_whatsapp });
      await banco.from('galerias').update({ cliente_id: clienteId }).eq('id', data.id);
    } catch (e: any) { console.error('[clientes]', e.message); }
    await criarPastaDoCliente(nome);
    return res.status(200).json(data);
  }

  // ——— Aba Entregas ———
  if (acao === 'entregas') {
    try { return res.status(200).json({ entregas: await comCapas(await listarEntregas(banco)) }); }
    catch (e: any) { return erro(res, 500, e.message); }
  }

  // ——— Cadastro de clientes ———
  if (acao === 'clientes') {
    const [c, g] = await Promise.all([
      banco.from('clientes').select('*').order('nome'),
      banco.from('galerias').select('id, titulo, status, cliente_id, criada_em, capa_foto_id').order('criada_em', { ascending: false }),
    ]);
    const falha = c.error || g.error;
    if (falha) return erro(res, 500, falha.message);
    const galerias = await comCapas(g.data || []);
    return res.status(200).json({
      clientes: (c.data || []).map((x: any) => ({ ...x, galerias: galerias.filter((y: any) => y.cliente_id === x.id) })),
      semCadastro: (g.data || []).filter((y: any) => !y.cliente_id).length,
    });
  }

  if (acao === 'cliente_salvar') {
    if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
    const campos = dadosCliente(corpo);
    if (!campos.nome) return erro(res, 400, 'Informe o nome do cliente.');
    const clienteId = String(corpo.id || '');
    try {
      const repetido = await acharCliente(campos, clienteId);
      if (repetido) return erro(res, 409, `Esse e-mail ou WhatsApp já está no cadastro de ${repetido.nome}.`);
    } catch (e: any) { return erro(res, 500, e.message); }
    const { error } = clienteId
      ? await banco.from('clientes').update(campos).eq('id', clienteId)
      : await banco.from('clientes').insert(campos);
    if (error) return erro(res, 500, error.message);
    let galerias = 0;
    if (clienteId) {
      try { galerias = await atualizarGaleriasDoCliente(banco, clienteId, campos); }
      catch (e: any) { return erro(res, 500, `O cadastro foi salvo, mas as galerias não foram atualizadas. Salve de novo. (${e.message})`); }
    }
    else await criarPastaDoCliente(campos.nome);
    return res.status(200).json({ ok: true, galerias });
  }

  if (acao === 'cliente_apagar') {
    if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
    // As galerias do cliente continuam existindo, só deixam de apontar para o cadastro.
    const { error } = await banco.from('clientes').delete().eq('id', String(corpo.id || ''));
    if (error) return erro(res, 500, error.message);
    return res.status(200).json({ ok: true });
  }

  // Cadastra os clientes das galerias criadas antes do cadastro existir.
  if (acao === 'cliente_importar') {
    if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
    const { data, error } = await banco.from('galerias').select('id, cliente_nome, cliente_email, cliente_whatsapp').is('cliente_id', null);
    if (error) return erro(res, 500, error.message);
    try {
      for (const g of data || []) {
        const clienteId = await clienteDaGaleria('', { nome: g.cliente_nome, email: g.cliente_email, whatsapp: g.cliente_whatsapp });
        await banco.from('galerias').update({ cliente_id: clienteId }).eq('id', g.id);
      }
    } catch (e: any) { return erro(res, 500, e.message); }
    return res.status(200).json({ ok: true });
  }

  const id = String(corpo.id || req.query.id || '');
  const servicos = { banco, linkEnvio, linkLeitura, apagarArquivos };

  // ——— Entrega das fotos tratadas (originais no Google Drive) ———
  // "drive_...": galeria montada a partir da "Escolha" e escolhidas separadas no "Tratamento".
  if (acao.startsWith('entrega_') || acao.startsWith('drive_')) {
    if (!['entrega_ver', 'entrega_pastas'].includes(acao) && req.method !== 'POST') return erro(res, 405, 'Use POST.');
    const executar = acao.startsWith('drive_') ? acaoDrive : acaoEntrega;
    const comEmail = { ...servicos, origem: origemSite(req), email: { configurado: emailConfigurado, estudio: emailEstudio, enviar: enviarEmailEntrega } };
    try { return res.status(200).json(await executar(acao, id, corpo, comEmail)); }
    catch (e: any) {
      if (!(e instanceof Recusa)) console.error('[entrega]', e.message);
      return erro(res, e instanceof Recusa ? e.status : 500, e.message);
    }
  }

  // Apaga a galeria de vez: fotos, seleção e pedidos. O cadastro do cliente fica.
  if (acao === 'apagar_galeria') {
    if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
    if (corpo.confirmacao !== 'APAGAR') return erro(res, 400, 'Digite APAGAR para confirmar.');
    const [f, p] = await Promise.all([
      banco.from('fotos').select('arquivo').eq('galeria_id', id),
      banco.from('pedidos').select('*').eq('galeria_id', id).eq('status', 'aguardando_pagamento'),
    ]);
    const falha = f.error || p.error;
    if (falha) return erro(res, 500, falha.message);
    // Cobrança em aberto é cancelada antes, para ninguém pagar uma galeria que não existe mais.
    for (const pedido of p.data || []) {
      if (!pedido.asaas_id) continue;
      if (!asaasConfigurado()) return erro(res, 409, 'Há uma cobrança em aberto no Asaas e ele não está configurado aqui. Arquive a galeria por enquanto.');
      try {
        if (!(await descartarCobranca(pedido))) return erro(res, 409, 'Um pedido desta galeria acabou de ser pago. Confira antes de apagar.');
      } catch (e: any) { return erro(res, 502, e.message); }
    }
    // Entrega aberta no Drive é fechada antes: a pasta não pode ficar compartilhada sem a galeria.
    let copias: string[] = [];
    try { copias = await aoApagarGaleria(id, servicos); }
    catch (e: any) { return erro(res, e instanceof Recusa ? e.status : 500, e.message); }
    const { error } = await banco.from('galerias').delete().eq('id', id);
    if (error) return erro(res, 500, error.message);
    try {
      await apagarArquivos([...(f.data || []).flatMap((x) => [chaveFoto(id, 'p', x.arquivo), chaveFoto(id, 'm', x.arquivo)]), ...copias]);
    } catch (e: any) { console.error('[apagar_galeria] fotos não removidas', id, e.message); }
    return res.status(200).json({ ok: true });
  }

  if (acao === 'detalhe') {
    const { data: g, error } = await banco.from('galerias').select('*').eq('id', id).single();
    if (error || !g) return erro(res, 404, 'Galeria não encontrada.');
    const [{ data: fotos }, { data: sel }, { data: pedidos }] = await Promise.all([
      banco.from('fotos').select('id, arquivo, chave_r2, largura, altura, ordem').eq('galeria_id', id).order('ordem'),
      banco.from('selecoes').select('foto_id').eq('galeria_id', id),
      banco.from('pedidos').select('*').eq('galeria_id', id).order('criado_em', { ascending: false }),
    ]);
    const lista = await Promise.all((fotos || []).map(async (f) => ({
      id: f.id, arquivo: f.arquivo, largura: f.largura, altura: f.altura,
      mini: fotoApagada(f) ? MINI_APAGADA : await linkLeitura(chaveFoto(id, 'm', f.arquivo)),
    })));
    const { senha_hash, ...galeria } = g;
    return res.status(200).json({ email_estudio: emailEstudio(), galeria: { ...galeria, tem_senha: !!senha_hash }, fotos: lista, selecionadas: (sel || []).map((s) => s.foto_id), pedidos });
  }

  if (acao === 'assinar_envio') {
    const arquivos: unknown[] = Array.isArray(corpo.arquivos) ? corpo.arquivos : [];
    if (!id || !arquivos.length || arquivos.length > 60) return erro(res, 400, 'Envie de 1 a 60 arquivos por vez.');
    if (!arquivos.every(arquivoValido)) return erro(res, 400, 'Nome de arquivo inválido.');
    // Passados os 90 dias, a galeria não recebe fotos de novo: o registro antigo esconderia o arquivo novo.
    const { count: apagadas } = await banco.from('fotos').select('id', { count: 'exact', head: true }).eq('galeria_id', id).eq('chave_r2', '');
    if (apagadas) return erro(res, 409, 'O prazo de guarda desta galeria acabou. Para novas fotos, crie outra galeria.');
    const links = await Promise.all((arquivos as string[]).map(async (a) => ({
      arquivo: a,
      previa: await linkEnvio(chaveFoto(id, 'p', a), 'image/jpeg'),
      mini: await linkEnvio(chaveFoto(id, 'm', a), 'image/jpeg'),
    })));
    return res.status(200).json({ links });
  }

  if (acao === 'registrar_fotos') {
    const fotos: any[] = Array.isArray(corpo.fotos) ? corpo.fotos : [];
    if (!id || !fotos.length || !fotos.every((f) => arquivoValido(f.arquivo))) return erro(res, 400, 'Lista de fotos inválida.');
    const { count } = await banco.from('fotos').select('id', { count: 'exact', head: true }).eq('galeria_id', id);
    const linhas = fotos.map((f, i) => ({
      galeria_id: id, arquivo: f.arquivo, chave_r2: chaveFoto(id, 'p', f.arquivo),
      largura: Number(f.largura) || null, altura: Number(f.altura) || null, ordem: (count || 0) + i,
    }));
    const { error } = await banco.from('fotos').upsert(linhas, { onConflict: 'galeria_id,arquivo', ignoreDuplicates: true });
    if (error) return erro(res, 500, error.message);
    const { data: g } = await banco.from('galerias').select('capa_foto_id').eq('id', id).single();
    if (g && !g.capa_foto_id) {
      const { data: primeira } = await banco.from('fotos').select('id').eq('galeria_id', id).order('ordem').limit(1).single();
      if (primeira) await banco.from('galerias').update({ capa_foto_id: primeira.id }).eq('id', id);
    }
    return res.status(200).json({ ok: true });
  }

  // Libera a galeria: gera a senha de acesso, protege a galeria e (se houver e-mail) envia ao cliente.
  if (acao === 'liberar' || acao === 'reenviar') {
    const { data: g } = await banco.from('galerias').select('*').eq('id', id).single();
    if (!g) return erro(res, 404, 'Galeria não encontrada.');
    const { count } = await banco.from('fotos').select('id', { count: 'exact', head: true }).eq('galeria_id', id);
    if (!count) return erro(res, 400, 'Envie as fotos antes de liberar.');
    let codigo: string = g.codigo_acesso;
    if (!codigo || acao === 'liberar' && corpo.nova_senha) {
      codigo = gerarCodigo();
    }
    const campos: Record<string, unknown> = { codigo_acesso: codigo, senha_hash: hashSenha(codigo) };
    if (g.status === 'rascunho') campos.status = 'enviada';
    await banco.from('galerias').update(campos).eq('id', id);
    const link = `${origemSite(req)}/galeria/${g.slug}?acesso=${codigo}`;
    // Quem recebe: o cliente, o estúdio, os dois ou ninguém. Sem escolha informada, só o cliente.
    const querCliente = corpo.enviar_email !== false && corpo.para_cliente !== false;
    const querCopia = corpo.enviar_email !== false && corpo.para_mim === true;
    const mandar = async (para: string, copia: boolean): Promise<string> => {
      if (!emailConfigurado()) return 'nao_configurado';
      try {
        const capa = g.capa_foto_id ? await banco.from('fotos').select('arquivo, chave_r2').eq('id', g.capa_foto_id).single() : null;
        await enviarEmailGaleria({
          para, copia, nome: g.cliente_nome, titulo: g.titulo, link, codigo, prazo: g.prazo,
          capa: capa?.data && !fotoApagada(capa.data) ? await linkLeitura(chaveFoto(id, 'm', capa.data.arquivo), 7 * 24 * 3600) : null,
        });
        return 'enviado';
      } catch (e: any) { return `falhou: ${e.message}`; }
    };
    const email = !querCliente ? 'nao_pedido' : !g.cliente_email ? 'sem_email' : await mandar(g.cliente_email, false);
    if (email === 'enviado') await banco.from('galerias').update({ email_enviado_em: new Date().toISOString() }).eq('id', id);
    const copia = querCopia ? await mandar(emailEstudio(), true) : 'nao_pedido';
    return res.status(200).json({ ok: true, codigo, link, email, copia });
  }

  // O cliente já escolheu por fora: registra a escolha e fecha a seleção, sem e-mail e sem cobrança.
  if (acao === 'registrar_escolha') {
    if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
    try {
      return res.status(200).json(await registrarEscolha(id, corpo, {
        banco, descartarCobranca,
        novaSenha: () => { const codigo = gerarCodigo(); return { codigo_acesso: codigo, senha_hash: hashSenha(codigo) }; },
      }));
    } catch (e: any) {
      if (!(e instanceof EscolhaRecusada)) console.error('[escolha]', e.message);
      return erro(res, e instanceof EscolhaRecusada ? e.status : 500, e.message);
    }
  }

  if (acao === 'atualizar') {
    const permitidos = ['titulo', 'prazo', 'data_sessao', 'fotos_contratadas', 'status', 'capa_foto_id', 'cliente_email', 'cliente_whatsapp'];
    const campos: Record<string, unknown> = {};
    for (const k of permitidos) if (k in corpo) campos[k] = corpo[k];
    for (const k of ['prazo', 'data_sessao']) if (campos[k] === '') campos[k] = null; // data apagada no painel
    if ('senha' in corpo) campos.senha_hash = corpo.senha ? hashSenha(String(corpo.senha)) : null;
    if ('entrega_dias' in corpo) {
      if (!PRAZOS_ENTREGA.includes(Number(corpo.entrega_dias))) return erro(res, 400, 'O prazo de entrega é de 5, 10 ou 15 dias.');
      campos.entrega_dias = Number(corpo.entrega_dias);
    }
    if (!Object.keys(campos).length) return erro(res, 400, 'Nada para atualizar.');
    const { error } = await banco.from('galerias').update(campos).eq('id', id);
    if (error && semColunaEntrega(error)) return erro(res, 409, 'Falta atualizar o banco: rode o arquivo supabase/004_prazo_entrega.sql no Supabase.');
    if (error) return erro(res, 500, error.message);
    return res.status(200).json({ ok: true });
  }

  if (acao === 'remover_foto') {
    const { data: f } = await banco.from('fotos').select('id, galeria_id, arquivo').eq('id', String(corpo.foto_id || '')).single();
    if (!f) return erro(res, 404, 'Foto não encontrada.');
    await banco.from('fotos').delete().eq('id', f.id);
    try { await apagarArquivos([chaveFoto(f.galeria_id, 'p', f.arquivo), chaveFoto(f.galeria_id, 'm', f.arquivo)]); }
    catch (e: any) { console.error('[remover_foto] arquivo não removido', f.id, e.message); }
    return res.status(200).json({ ok: true });
  }

  // Pergunta ao Asaas se já foi pago (além do aviso automático).
  if (acao === 'conferir_pagamento') {
    const { data: p } = await banco.from('pedidos').select('*').eq('id', String(corpo.pedido_id || '')).single();
    if (!p) return erro(res, 404, 'Pedido não encontrado.');
    try { return res.status(200).json({ pago: await sincronizarCobranca(p) }); }
    catch (e: any) { return erro(res, 502, e.message); }
  }

  if (acao === 'pedido_pago') {
    const pago = !!corpo.pago;
    if (pago) {
      // Recebido por fora: uma cobrança em aberto no Asaas precisa ser cancelada para o cliente não pagar duas vezes.
      const { data: p } = await banco.from('pedidos').select('*').eq('id', String(corpo.pedido_id || '')).single();
      if (!p) return erro(res, 404, 'Pedido não encontrado.');
      try {
        if (p.status === 'aguardando_pagamento' && !(await descartarCobranca(p))) return erro(res, 409, 'Este pedido já foi pago pelo Asaas.');
      } catch (e: any) { return erro(res, 502, e.message); }
    }
    const { error } = await banco.from('pedidos')
      .update({ status: pago ? 'pago' : 'aguardando_pagamento', pago_em: pago ? new Date().toISOString() : null })
      .eq('id', String(corpo.pedido_id || ''));
    if (error) return erro(res, 500, error.message);
    if (pago) {
      const { data: p } = await banco.from('pedidos').select('galeria_id').eq('id', String(corpo.pedido_id || '')).single();
      if (p) await banco.from('galerias').update({ status: 'selecao_finalizada' }).eq('id', p.galeria_id).eq('status', 'enviada');
    }
    return res.status(200).json({ ok: true });
  }

  return erro(res, 400, 'Ação desconhecida.');
}
