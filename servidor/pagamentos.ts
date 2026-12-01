// Estado do pagamento no Asaas, Pix ou cartão (usado pela galeria, pelo painel e pelo aviso automático do Asaas).
import { db } from './base.js';
import { asaasConfigurado, cobrancaPaga, cancelarCobranca } from './asaas.js';
import { avisarSelecao } from './avisos.js';
import { confirmarImpressos, temImpresso } from './impressos.js';

/** Confere no Asaas; se foi pago, marca o pedido e fecha a seleção. Devolve true se o pedido está pago. */
export const sincronizarCobranca = async (pedido: any): Promise<boolean> => {
  if (pedido.status === 'pago') return true;
  if (pedido.status !== 'aguardando_pagamento' || !pedido.asaas_id || !asaasConfigurado()) return false;
  if (!(await cobrancaPaga(pedido, pedido.id, Number(pedido.cobranca_total)))) return false;
  const banco = db();
  const { data: virou, error } = await banco.from('pedidos')
    .update({ status: 'pago', pago_em: new Date().toISOString() })
    .eq('id', pedido.id).eq('status', 'aguardando_pagamento').select('id');
  if (error) throw new Error(error.message);
  // Quadros/álbum comprados depois da entrega: só quem marcou como pago confirma (a tela e o webhook podem chegar juntos).
  if (temImpresso(pedido.itens)) {
    const { data: gal } = await banco.from('galerias').select('status').eq('id', pedido.galeria_id).single();
    if (gal?.status === 'entregue') { if (virou?.length) await confirmarImpressos(pedido, banco); return true; }
  }
  // Só quem de fato fechou a seleção avisa (a tela do cliente e o webhook podem chegar juntos).
  const { data: fechou } = await banco.from('galerias').update({ status: 'selecao_finalizada' })
    .eq('id', pedido.galeria_id).eq('status', 'enviada').select('id');
  if (fechou?.length) await avisarSelecao(pedido.galeria_id, 'concluida');
  return true;
};

/**
 * Cancela a cobrança em aberto antes de o pedido mudar (para ninguém pagar um valor antigo).
 * Devolve false se ela já tinha sido paga: nesse caso o pedido não pode mais mudar.
 */
export const descartarCobranca = async (pedido: any): Promise<boolean> => {
  if (!pedido?.asaas_id) return true;
  if (await sincronizarCobranca(pedido)) return false;
  await cancelarCobranca(pedido);
  const { error } = await db().from('pedidos')
    .update({ forma: 'pix', asaas_id: null, asaas_parcelamento_id: null, cobranca_url: null, cartao_parcelas: null, cobranca_total: null })
    .eq('id', pedido.id);
  if (error) throw new Error(error.message);
  return true;
};
