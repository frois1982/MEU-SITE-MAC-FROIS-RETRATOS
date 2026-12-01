// API da galeria do CLIENTE: carregar fotos, escolher, montar o pedido (preços calculados aqui) e concluir.
import { db, linkLeitura, chaveFoto, criarSessao, lerSessao, cookie, conferirSenha, erro } from '../servidor/base.js';
import { calcularPedido } from '../servidor/precos.js';
import { codigoPedido, ehImpresso } from '../lib/pedido.js';
import { avisarSelecao } from '../servidor/avisos.js';
import { opcoesCartao, documentoValido } from '../lib/cartao.js';
import { asaasConfigurado, taxasCartao, criarCobranca, cancelarCobranca, qrPix } from '../servidor/asaas.js';
import { sincronizarCobranca, descartarCobranca } from '../servidor/pagamentos.js';
import { entregaDoCliente, fotoApagada, registrarDownload } from '../servidor/entregas.js';
import { entregaAberta } from '../servidor/impressos.js';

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
  const indisponivel = !g || g.status === 'rascunho' || g.status === 'arquivada';
  if (indisponivel && acao === 'pagina') {
    // Galeria inexistente (ou /galeria/demo): entrega o site normal; a própria tela mostra o aviso.
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const proto = String(req.headers['x-forwarded-proto'] || (req.socket?.encrypted ? 'https' : 'http')).split(',')[0];
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(await fetch(`${proto}://${host}/index.html`).then((r) => r.text()));
  }
  if (!g || indisponivel) return erro(res, 404, 'Galeria não encontrada.');

  // ——— Prévia do link (WhatsApp, Instagram, e-mail): foto de capa + nome, sem precisar de senha ———
  if (acao === 'capa') {
    const { data: f } = g.capa_foto_id
      ? await banco.from('fotos').select('arquivo, chave_r2').eq('id', g.capa_foto_id).single()
      : await banco.from('fotos').select('arquivo, chave_r2').eq('galeria_id', g.id).order('ordem').limit(1).single();
    if (!f || fotoApagada(f)) return erro(res, 404, 'Sem capa.');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.statusCode = 302;
    res.setHeader('Location', await linkLeitura(chaveFoto(g.id, 'm', f.arquivo), 24 * 3600));
    return res.end();
  }
  if (acao === 'pagina') {
    // A Vercel manda /galeria/<slug> para cá: devolvemos o site normal com as etiquetas da prévia já preenchidas.
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const proto = String(req.headers['x-forwarded-proto'] || (req.socket?.encrypted ? 'https' : 'http')).split(',')[0];
    const origem = `${proto}://${host}`;
    const base = await fetch(`${origem}/index.html`).then((r) => r.text());
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const primeiro = String(g.cliente_nome).split(' ')[0];
    const titulo = esc(`${primeiro}, suas fotos estão prontas · Mac Frois`);
    const desc = esc(`${g.titulo}. Escolha as suas fotos favoritas.`);
    const imagem = `${origem}/api/galeria?acao=capa&slug=${g.slug}`;
    const etiquetas = `<title>${titulo}</title>
<meta name="robots" content="noindex, nofollow">
<meta property="og:type" content="website">
<meta property="og:title" content="${titulo}">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="${imagem}">
<meta property="og:image:width" content="640">
<meta property="og:image:alt" content="${esc(`Retrato de ${primeiro}`)}">
<meta property="og:url" content="${origem}/galeria/${g.slug}">
<meta name="twitter:card" content="summary_large_image">`;
    const html = base
      .replace(/<title>[\s\S]*?<\/title>/i, '')
      .replace(/<meta[^>]+(property="og:[^"]+"|name="twitter:[^"]+"|name="description"|name="robots")[^>]*>\s*/gi, '')
      .replace(/<head>/i, `<head>\n${etiquetas}`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).send(html);
  }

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
    const [{ data: fotos }, { data: sel }, { data: pagos }] = await Promise.all([
      banco.from('fotos').select('id, arquivo, chave_r2, largura, altura, ordem').eq('galeria_id', g.id).order('ordem'),
      banco.from('selecoes').select('foto_id').eq('galeria_id', g.id),
      bloqueada ? banco.from('pedidos').select('itens').eq('galeria_id', g.id).eq('status', 'pago') : Promise.resolve({ data: [] as any[] }),
    ]);
    // Para a tela de obrigado, quando o cliente reabre o link: ele pediu algum impresso?
    const impressos = (pagos || []).some((p: any) => (p.itens || []).some((i: any) => ehImpresso(String(i.nome))));
    const lista = await Promise.all((fotos || []).filter((f) => !fotoApagada(f)).map(async (f) => ({
      id: f.id, arquivo: f.arquivo, largura: f.largura, altura: f.altura,
      grande: await linkLeitura(chaveFoto(g.id, 'p', f.arquivo)),
      mini: await linkLeitura(chaveFoto(g.id, 'm', f.arquivo)),
    })));
    // Fotos tratadas já entregues pelo site. Sem a tabela no banco, a consulta falha e vale a tela de obrigado.
    const entrega = g.status === 'entregue'
      ? await entregaDoCliente((await banco.from('entregas').select('*').eq('galeria_id', g.id).maybeSingle()).data, (chave) => linkLeitura(chave))
      : null;
    return res.status(200).json({
      entrega,
      galeria: {
        slug: g.slug, cliente: g.cliente_nome.split(' ')[0], titulo: g.titulo, data: g.data_sessao, prazo: g.prazo,
        fotosContratadas: g.fotos_contratadas, faixas: g.faixas, capa: g.capa_foto_id, status: g.status, bloqueada,
        // Sem a coluna no banco vale o prazo máximo.
        entregaDias: g.entrega_dias ?? 15, impressos,
      },
      fotos: lista,
      selecionadas: (sel || []).map((s) => s.foto_id),
    });
  }

  if (req.method !== 'POST') return erro(res, 405, 'Use POST.');

  // O cliente iniciou um download das fotos tratadas: o painel mostra quando e quantas. Falha aqui nunca atrapalha o cliente.
  if (acao === 'baixou') {
    try { return res.status(200).json(await registrarDownload(banco, g.id, corpo.arquivos)); }
    catch { return res.status(200).json({ registrado: 0 }); }
  }

  const pedidoAberto = async () =>
    (await banco.from('pedidos').select('*').eq('galeria_id', g.id).eq('status', 'aguardando_pagamento').maybeSingle()).data;
  const JA_PAGO = 'O pagamento já foi aprovado. Atualize a página.';

  // A tela pergunta "já foi pago?" (vem antes do bloqueio: depois de pago a seleção fica fechada).
  if (acao === 'cobranca_status') {
    const { data: p } = await banco.from('pedidos').select('*').eq('galeria_id', g.id).eq('codigo', String(corpo.codigo || '')).single();
    if (!p) return erro(res, 404, 'Pedido não encontrado.');
    try { return res.status(200).json({ pago: await sincronizarCobranca(p) }); }
    catch (e: any) { console.error('[cobranca_status]', e.message); return erro(res, 502, 'Não consegui consultar o pagamento agora.'); }
  }

  // Depois da entrega, enquanto o download está aberto, o cliente ainda pode comprar quadros e álbum (só eles).
  let impressos = false;
  if (g.status === 'entregue' && ['pedido', 'cobrar', 'concluir'].includes(acao)) {
    const { data: linha } = await banco.from('entregas').select('status, expira_em').eq('galeria_id', g.id).maybeSingle();
    if (!entregaAberta(linha)) return erro(res, 409, 'O prazo desta entrega terminou. Fale com o Mac para pedir quadros ou álbum.');
    impressos = true;
  }
  if (bloqueada && !impressos) return erro(res, 409, 'Sua seleção já foi enviada. Fale com o Mac para alterar.');

  if (acao === 'selecionar') {
    const fotoId = String(corpo.foto_id || '');
    const { data: f } = await banco.from('fotos').select('id').eq('id', fotoId).eq('galeria_id', g.id).single();
    if (!f) return erro(res, 404, 'Foto não encontrada.');
    // Mudou a seleção: uma cobrança em aberto ficaria com o valor antigo.
    const emAberto = await pedidoAberto();
    if (emAberto && !(await descartarCobranca(emAberto))) return erro(res, 409, JA_PAGO);
    const r = corpo.marcada
      ? await banco.from('selecoes').upsert({ galeria_id: g.id, foto_id: fotoId }, { onConflict: 'galeria_id,foto_id', ignoreDuplicates: true })
      : await banco.from('selecoes').delete().eq('galeria_id', g.id).eq('foto_id', fotoId);
    if (r.error) return erro(res, 500, r.error.message);
    return res.status(200).json({ ok: true });
  }

  if (acao === 'pedido') {
    const { count } = await banco.from('selecoes').select('foto_id', { count: 'exact', head: true }).eq('galeria_id', g.id);
    const selecionadas = count || 0;
    if (!impressos && selecionadas < g.fotos_contratadas) return erro(res, 400, `Escolha pelo menos ${g.fotos_contratadas} fotos.`);
    const { itens, total } = calcularPedido(selecionadas, g.fotos_contratadas, g.faixas, corpo.carrinho || {}, impressos);
    if (impressos && (!itens.length || total <= 0)) return erro(res, 400, 'Escolha pelo menos um quadro, mini-quadros ou o álbum.');
    const responder = async (p: any) => {
      let cartao = null;
      if (asaasConfigurado() && Number(p.total) > 0) {
        // Se a consulta das taxas falhar, o Pix continua disponível.
        try { cartao = opcoesCartao(Number(p.total), await taxasCartao()); }
        catch (e: any) { console.error('[cartao]', e.message); }
      }
      // asaas: false = chave não configurada; a tela pede para o cliente falar com o Mac.
      return res.status(200).json({ codigo: p.codigo, itens: p.itens, total: p.total, cartao, asaas: asaasConfigurado() });
    };
    // Itens diferentes: a cobrança anterior deixa de valer.
    const anterior = await pedidoAberto();
    const resumo = (lista: any[]) => lista.map((i) => `${i.nome}|${i.detalhe}|${Number(i.valor)}`).join(';');
    if (anterior && resumo(anterior.itens) !== resumo(itens) && !(await descartarCobranca(anterior))) return erro(res, 409, JA_PAGO);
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
    if (existente) return responder(existente);
    const { data: p, error } = await banco.from('pedidos').insert({
      galeria_id: g.id, codigo: codigoPedido(g.cliente_nome), itens, total,
      forma: total > 0 ? 'pix' : 'sem_custo', status: total > 0 ? 'aguardando_pagamento' : 'pago',
      pago_em: total > 0 ? null : new Date().toISOString(),
    }).select('codigo, itens, total').single();
    if (error?.code === '23505') {
      // Duas chamadas ao mesmo tempo: a outra criou primeiro. Usa a dela.
      const outro = await atualizarAberto();
      if (outro) return responder(outro);
    }
    if (error) return erro(res, 500, error.message);
    // Sem pagamento pelo site, o Mac precisa saber logo que o cliente chegou ao fim da escolha.
    if (total > 0 && !asaasConfigurado() && !impressos) await avisarSelecao(g.id, 'falta_pagar');
    return responder(p);
  }

  // Cria a cobrança no Asaas: devolve o QR Code (Pix) ou o endereço da página segura (cartão).
  if (acao === 'cobrar') {
    if (!asaasConfigurado()) return erro(res, 503, 'Pagamento indisponível no momento. Fale com o Mac.');
    const forma = corpo.forma === 'cartao' ? 'cartao' : 'pix';
    const nome = String(corpo.nome || '').trim().slice(0, 100);
    const documento = String(corpo.documento || '').replace(/\D/g, '');
    const parcelas = forma === 'pix' ? 1 : Number(corpo.parcelas);
    if (nome.length < 5 || !nome.includes(' ')) return erro(res, 400, 'Informe o nome completo.');
    if (!documentoValido(documento)) return erro(res, 400, 'CPF ou CNPJ inválido.');
    const p = await pedidoAberto();
    if (!p || p.codigo !== String(corpo.codigo || '')) return erro(res, 404, 'Pedido não encontrado.');
    try {
      // O valor vem sempre do pedido guardado no servidor e das taxas da conta.
      // No Pix o cliente paga o valor do pedido, sem acréscimo.
      const opcao = forma === 'pix'
        ? { parcelas: 1, parcela: Number(p.total), total: Number(p.total) }
        : opcoesCartao(Number(p.total), await taxasCartao()).find((o) => o.parcelas === parcelas);
      if (!opcao) return erro(res, 400, 'Número de parcelas indisponível.');
      // Sempre uma cobrança nova: assim o nome e o CPF digitados agora são os que valem.
      if (!(await descartarCobranca(p))) return erro(res, 409, JA_PAGO);
      const c = await criarCobranca({
        forma, nome, documento, parcelas, total: opcao.total, referencia: p.id, descricao: `${g.titulo} · pedido ${p.codigo}`,
      });
      // "is null": se outra chamada criou uma cobrança ao mesmo tempo, esta é cancelada.
      const { data: salvo, error } = await banco.from('pedidos').update({
        forma, asaas_id: c.id, asaas_parcelamento_id: c.parcelamento, cobranca_url: c.url,
        cartao_parcelas: forma === 'cartao' ? parcelas : null, cobranca_total: opcao.total,
      }).eq('id', p.id).is('asaas_id', null).select('id').maybeSingle();
      if (error || !salvo) {
        await cancelarCobranca({ asaas_id: c.id, asaas_parcelamento_id: c.parcelamento });
        if (error) console.error('[cartao]', error.message);
        return erro(res, 409, 'Não foi possível preparar o pagamento. Tente de novo.');
      }
      // Falha no QR é problema da conta (ex.: sem chave Pix no Asaas): o motivo fica no log, não vai para o cliente.
      const pix = forma === 'pix' ? await qrPix(c.id).catch((e) => { throw Object.assign(e, { status: 502 }); }) : null;
      return res.status(200).json({ url: c.url, pix, ...opcao });
    } catch (e: any) {
      console.error('[cobrar]', e.message);
      return erro(res, 502, e.status === 400 ? e.message : 'Não consegui gerar o pagamento agora. Tente de novo ou fale comigo.');
    }
  }

  if (acao === 'concluir') {
    const { data: p } = await banco.from('pedidos').select('*').eq('galeria_id', g.id).eq('codigo', String(corpo.codigo || '')).single();
    if (!p) return erro(res, 404, 'Pedido não encontrado.');
    // Só um pedido pago (ou sem custo) fecha a seleção.
    if (p.status !== 'pago') return erro(res, 409, 'O pagamento ainda não foi confirmado.');
    if (impressos) return res.status(200).json({ ok: true }); // a galeria já está entregue; nada a fechar
    const { data: fechou } = await banco.from('galerias').update({ status: 'selecao_finalizada' })
      .eq('id', g.id).in('status', ['rascunho', 'enviada']).select('id');
    if (fechou?.length) await avisarSelecao(g.id, 'concluida');
    return res.status(200).json({ ok: true });
  }

  return erro(res, 400, 'Ação desconhecida.');
}
