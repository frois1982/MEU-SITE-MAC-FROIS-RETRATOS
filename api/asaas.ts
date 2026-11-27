// Aviso automático (webhook) do Asaas: "um pagamento mudou".
// Só aceitamos com o código secreto combinado, e mesmo assim não confiamos no conteúdo:
// o site pergunta de volta ao Asaas se o pedido foi realmente pago.
import { db, iguaisSeguro, erro } from '../servidor/base.js';
import { sincronizarCobranca } from '../servidor/pagamentos.js';

export const config = { runtime: 'nodejs' };

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return erro(res, 405, 'Use POST.');
  const segredo = process.env.ASAAS_WEBHOOK_TOKEN || '';
  if (segredo.length < 32 || !iguaisSeguro(String(req.headers['asaas-access-token'] || ''), segredo)) {
    return erro(res, 401, 'Não autorizado.');
  }
  const referencia = String(req.body?.payment?.externalReference || '');
  if (!/^[0-9a-f-]{36}$/i.test(referencia)) return res.status(200).json({ ok: true }); // cobrança que não é do site
  try {
    const { data: pedido, error } = await db().from('pedidos').select('*').eq('id', referencia).maybeSingle();
    if (error) throw new Error(error.message);
    if (pedido) await sincronizarCobranca(pedido);
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    console.error('[asaas]', e.message);
    return erro(res, 500, 'Tente de novo.'); // o Asaas reenvia depois
  }
}
