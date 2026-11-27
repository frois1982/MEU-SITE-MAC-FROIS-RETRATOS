// API do painel /estudio (só o Mac). Uma função só, com ?acao=..., para não gastar o limite de funções da Vercel.
import {
  db, linkLeitura, linkEnvio, apagarArquivos, chaveFoto, criarSessao, lerSessao, cookie,
  hashSenha, iguaisSeguro, erro,
} from '../servidor/base.js';
import { enviarEmailGaleria, emailConfigurado } from '../servidor/email.js';
import { sincronizarCobranca, descartarCobranca } from '../servidor/pagamentos.js';
import { randomBytes } from 'node:crypto';

export const config = { runtime: 'nodejs' };

const COOKIE = 'estudio';
const HORAS = 12;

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
      .select('id, slug, cliente_nome, titulo, data_sessao, prazo, fotos_contratadas, status, criada_em, fotos!fotos_galeria_id_fkey(count), selecoes(count), pedidos(status, total)')
      .order('criada_em', { ascending: false });
    if (error) return erro(res, 500, error.message);
    return res.status(200).json({ galerias: data });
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
    const { data, error } = await banco.from('galerias').insert(registro).select('id, slug').single();
    if (error) return erro(res, 500, error.message);
    return res.status(200).json(data);
  }

  const id = String(corpo.id || req.query.id || '');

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
      mini: await linkLeitura(chaveFoto(id, 'm', f.arquivo)),
    })));
    const { senha_hash, ...galeria } = g;
    return res.status(200).json({ galeria: { ...galeria, tem_senha: !!senha_hash }, fotos: lista, selecionadas: (sel || []).map((s) => s.foto_id), pedidos });
  }

  if (acao === 'assinar_envio') {
    const arquivos: unknown[] = Array.isArray(corpo.arquivos) ? corpo.arquivos : [];
    if (!id || !arquivos.length || arquivos.length > 60) return erro(res, 400, 'Envie de 1 a 60 arquivos por vez.');
    if (!arquivos.every(arquivoValido)) return erro(res, 400, 'Nome de arquivo inválido.');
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
    let email: string = 'sem_email';
    if (corpo.enviar_email !== false && g.cliente_email) {
      if (!emailConfigurado()) email = 'nao_configurado';
      else {
        try {
          const capa = g.capa_foto_id ? await banco.from('fotos').select('arquivo').eq('id', g.capa_foto_id).single() : null;
          await enviarEmailGaleria({
            para: g.cliente_email, nome: g.cliente_nome, titulo: g.titulo, link, codigo, prazo: g.prazo,
            capa: capa?.data ? await linkLeitura(chaveFoto(id, 'm', capa.data.arquivo), 7 * 24 * 3600) : null,
          });
          await banco.from('galerias').update({ email_enviado_em: new Date().toISOString() }).eq('id', id);
          email = 'enviado';
        } catch (e: any) { email = `falhou: ${e.message}`; }
      }
    }
    return res.status(200).json({ ok: true, codigo, link, email });
  }

  if (acao === 'atualizar') {
    const permitidos = ['titulo', 'prazo', 'data_sessao', 'fotos_contratadas', 'status', 'capa_foto_id', 'cliente_email', 'cliente_whatsapp'];
    const campos: Record<string, unknown> = {};
    for (const k of permitidos) if (k in corpo) campos[k] = corpo[k];
    if ('senha' in corpo) campos.senha_hash = corpo.senha ? hashSenha(String(corpo.senha)) : null;
    if (!Object.keys(campos).length) return erro(res, 400, 'Nada para atualizar.');
    const { error } = await banco.from('galerias').update(campos).eq('id', id);
    if (error) return erro(res, 500, error.message);
    return res.status(200).json({ ok: true });
  }

  if (acao === 'remover_foto') {
    const { data: f } = await banco.from('fotos').select('id, galeria_id, arquivo').eq('id', String(corpo.foto_id || '')).single();
    if (!f) return erro(res, 404, 'Foto não encontrada.');
    await banco.from('fotos').delete().eq('id', f.id);
    await apagarArquivos([chaveFoto(f.galeria_id, 'p', f.arquivo), chaveFoto(f.galeria_id, 'm', f.arquivo)]);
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
