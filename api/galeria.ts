// API da galeria do CLIENTE: carregar fotos, escolher, montar o pedido (preços calculados aqui) e concluir.
import { db, linkLeitura, chaveFoto, criarSessao, lerSessao, cookie, conferirSenha, erro } from '../servidor/base';
import { calcularPedido } from '../servidor/precos';
import { codigoPedido } from '../lib/pix';

export const config = { runtime: 'nodejs' };

const HORAS = 24 * 7;
const nomeCookie = (slug: string) => `g_${slug.replace(/[^a-z0-9-]/gi, '')}`;

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const acao = String(req.query.acao || '');
  const corpo = (req.body && typeof req.body === 'object') ? req.body : {};
  const slug = String(corpo.slug || req.query.slug || '');
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return erro(res, 400, 'Link inválido.');

  const banco = db();
  const { data: g } = await banco.from('galerias').select('*').eq('slug', slug).single();
  if (!g || g.status === 'rascunho' || g.status === 'arquivada') return erro(res, 404, 'Galeria não encontrada.');

  // Senha (opcional): depois de digitada, vale por 7 dias neste aparelho.
  if (acao === 'senha') {
    if (!conferirSenha(String(corpo.senha || ''), g.senha_hash)) {
      await new Promise((r) => setTimeout(r, 500));
      return erro(res, 401, 'Senha incorreta.');
    }
    res.setHeader('Set-Cookie', cookie(nomeCookie(slug), criarSessao({ g: g.id }, HORAS), HORAS, req));
    return res.status(200).json({ ok: true });
  }
  if (g.senha_hash && lerSessao(req.cookies?.[nomeCookie(slug)])?.g !== g.id) {
    return res.status(401).json({ precisaSenha: true, cliente: g.cliente_nome });
  }

  const bloqueada = g.status === 'selecao_finalizada' || g.status === 'entregue';

  if (acao === 'carregar') {
    const [{ data: fotos }, { data: sel }] = await Promise.all([
      banco.from('fotos').select('id, arquivo, largura, altura, ordem').eq('galeria_id', g.id).order('ordem'),
      banco.from('selecoes').select('foto_id').eq('galeria_id', g.id),
    ]);
    const lista = await Promise.all((fotos || []).map(async (f) => ({
      id: f.id, arquivo: f.arquivo, largura: f.largura, altura: f.altura,
      grande: await linkLeitura(chaveFoto(g.id, 'p', f.arquivo)),
      mini: await linkLeitura(chaveFoto(g.id, 'm', f.arquivo)),
    })));
    return res.status(200).json({
      galeria: {
        slug: g.slug, cliente: g.cliente_nome.split(' ')[0], titulo: g.titulo, data: g.data_sessao, prazo: g.prazo,
        fotosContratadas: g.fotos_contratadas, faixas: g.faixas, capa: g.capa_foto_id, status: g.status, bloqueada,
      },
      fotos: lista,
      selecionadas: (sel || []).map((s) => s.foto_id),
    });
  }

  if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
  if (bloqueada) return erro(res, 409, 'Sua seleção já foi enviada. Fale com o Mac para alterar.');

  if (acao === 'selecionar') {
    const fotoId = String(corpo.foto_id || '');
    const { data: f } = await banco.from('fotos').select('id').eq('id', fotoId).eq('galeria_id', g.id).single();
    if (!f) return erro(res, 404, 'Foto não encontrada.');
    const r = corpo.marcada
      ? await banco.from('selecoes').upsert({ galeria_id: g.id, foto_id: fotoId }, { onConflict: 'galeria_id,foto_id', ignoreDuplicates: true })
      : await banco.from('selecoes').delete().eq('galeria_id', g.id).eq('foto_id', fotoId);
    if (r.error) return erro(res, 500, r.error.message);
    return res.status(200).json({ ok: true });
  }

  if (acao === 'pedido') {
    const { count } = await banco.from('selecoes').select('foto_id', { count: 'exact', head: true }).eq('galeria_id', g.id);
    const selecionadas = count || 0;
    if (selecionadas < g.fotos_contratadas) return erro(res, 400, `Escolha pelo menos ${g.fotos_contratadas} fotos.`);
    const { itens, total } = calcularPedido(selecionadas, g.fotos_contratadas, g.faixas, corpo.carrinho || {});
    // No máximo UM pedido em aberto por galeria (o banco garante com um índice único).
    // Se já existe, ele é atualizado (o cliente voltou e mudou algo) e mantém o mesmo código.
    const atualizarAberto = async () => {
      const { data: aberto } = await banco.from('pedidos').select('id').eq('galeria_id', g.id).eq('status', 'aguardando_pagamento').maybeSingle();
      if (!aberto) return null;
      if (total === 0) {
        const { data } = await banco.from('pedidos').update({ itens, total, forma: 'sem_custo', status: 'pago', pago_em: new Date().toISOString() })
          .eq('id', aberto.id).select('codigo, itens, total').single();
        return data;
      }
      const { data } = await banco.from('pedidos').update({ itens, total }).eq('id', aberto.id).select('codigo, itens, total').single();
      return data;
    };
    const existente = await atualizarAberto();
    if (existente) return res.status(200).json(existente);
    const { data: p, error } = await banco.from('pedidos').insert({
      galeria_id: g.id, codigo: codigoPedido(g.cliente_nome), itens, total,
      forma: total > 0 ? 'pix' : 'sem_custo', status: total > 0 ? 'aguardando_pagamento' : 'pago',
      pago_em: total > 0 ? null : new Date().toISOString(),
    }).select('codigo, itens, total').single();
    if (error?.code === '23505') {
      // Duas chamadas ao mesmo tempo: a outra criou primeiro. Usa a dela.
      const outro = await atualizarAberto();
      if (outro) return res.status(200).json(outro);
    }
    if (error) return erro(res, 500, error.message);
    return res.status(200).json(p);
  }

  if (acao === 'concluir') {
    const { data: p } = await banco.from('pedidos').select('id').eq('galeria_id', g.id).eq('codigo', String(corpo.codigo || '')).single();
    if (!p) return erro(res, 404, 'Pedido não encontrado.');
    await banco.from('galerias').update({ status: 'selecao_finalizada' }).eq('id', g.id);
    return res.status(200).json({ ok: true });
  }

  return erro(res, 400, 'Ação desconhecida.');
}
