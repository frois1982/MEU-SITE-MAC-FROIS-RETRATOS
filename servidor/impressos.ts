// Pedido de quadros e álbum feito DEPOIS da entrega das fotos tratadas: confirmação ao cliente e aviso ao estúdio.
import { db } from './base.js';
import { ehImpresso } from '../lib/pedido.js';
import { prazoDoItem } from '../lib/producao.js';
import { emailConfigurado, enviarEmailImpressos, enviarAvisoImpressos } from './email.js';

/** O download ainda está aberto? Só nesse período a loja de impressos funciona. */
export const entregaAberta = (linha: { status?: string; expira_em?: string | null } | null | undefined, agora = Date.now()) =>
  !!linha && linha.status === 'liberada' && !!linha.expira_em && agora < Date.parse(linha.expira_em);

/** O pedido tem algum quadro/álbum? */
export const temImpresso = (itens: { nome: string }[] | null | undefined) => (itens || []).some((i) => ehImpresso(String(i.nome)));

/** Chamado uma única vez, por quem marcou o pedido como pago. Nunca derruba quem chamou. */
export const confirmarImpressos = async (pedido: any, banco: any = db()) => {
  if (!emailConfigurado()) return;
  try {
    const { data: g } = await banco.from('galerias').select('id, cliente_nome, cliente_email, titulo').eq('id', pedido.galeria_id).single();
    if (!g) return;
    const itens = (pedido.itens || []).filter((i: any) => ehImpresso(String(i.nome)))
      .map((i: any) => ({ nome: String(i.nome), detalhe: String(i.detalhe || ''), valor: Number(i.valor), dias: prazoDoItem(String(i.nome)) }));
    const total = Number(pedido.total);
    if (g.cliente_email) {
      try { await enviarEmailImpressos({ para: g.cliente_email, nome: g.cliente_nome, titulo: g.titulo, codigo: pedido.codigo, total, itens }); }
      catch (e: any) { console.error('[impressos:cliente]', e.message); }
    }
    await enviarAvisoImpressos({
      cliente: g.cliente_nome, titulo: g.titulo, total,
      itens: itens.map((i: any) => `${i.nome} — ${i.detalhe}${i.dias ? ` (${i.dias} dias)` : ''}`),
      link: `${(process.env.SITE_URL || 'https://www.macfrois.com.br').replace(/\/$/, '')}/estudio/${g.id}`,
    });
  } catch (e: any) { console.error('[impressos]', e.message); }
};
