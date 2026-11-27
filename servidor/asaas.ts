// Pix e cartão pelo Asaas. O número do cartão NUNCA passa pelo site: o cliente digita na página do Asaas.
import type { TaxasCartao } from '../lib/cartao.js';

const producao = () => process.env.ASAAS_AMBIENTE === 'producao';
const chave = () => process.env.ASAAS_API_KEY || '';

/** Só liga o Asaas se a chave for do mesmo ambiente configurado (evita misturar teste com dinheiro real). */
export const asaasConfigurado = () => chave().startsWith(producao() ? '$aact_prod_' : '$aact_hmlg_');

export class ErroAsaas extends Error {
  status: number;
  constructor(mensagem: string, status: number) { super(mensagem); this.status = status; }
}

const api = async (rota: string, metodo = 'GET', corpo?: unknown): Promise<any> => {
  if (!asaasConfigurado()) throw new ErroAsaas('Asaas não configurado.', 503);
  const base = producao() ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3';
  const r = await fetch(`${base}/${rota}`, {
    method: metodo,
    headers: { access_token: chave(), 'content-type': 'application/json', 'user-agent': 'galeria-site' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErroAsaas(j.errors?.[0]?.description || `Asaas respondeu ${r.status}.`, r.status);
  return j;
};

let cache: { quando: number; taxas: TaxasCartao } | null = null;
/** Taxas vigentes da própria conta (inclui a promoção e a data em que ela acaba). */
export const taxasCartao = async (): Promise<TaxasCartao> => {
  if (cache && Date.now() - cache.quando < 10 * 60_000) return cache.taxas;
  const c = (await api('myAccount/fees'))?.payment?.creditCard;
  const num = (v: unknown) => {
    if (typeof v !== 'number' || !(v >= 0 && v < 30)) throw new ErroAsaas('Taxas do cartão indisponíveis.', 502);
    return v;
  };
  const taxas: TaxasCartao = {
    fixa: num(c?.operationValue),
    normal: { avista: num(c.oneInstallmentPercentage), ate6: num(c.upToSixInstallmentsPercentage), ate12: num(c.upToTwelveInstallmentsPercentage) },
    promo: c.hasValidDiscount
      ? { avista: num(c.discountOneInstallmentPercentage), ate6: num(c.discountUpToSixInstallmentsPercentage), ate12: num(c.discountUpToTwelveInstallmentsPercentage) }
      : null,
    promoAte: c.hasValidDiscount ? String(c.discountExpiration || '').slice(0, 10) || null : null,
  };
  cache = { quando: Date.now(), taxas };
  return taxas;
};

export const criarCobranca = async (d: {
  forma: 'pix' | 'cartao'; nome: string; documento: string; parcelas: number; total: number; referencia: string; descricao: string;
}) => {
  const achados = await api(`customers?cpfCnpj=${d.documento}&limit=1`);
  const cliente = achados.data?.[0]?.id
    // notificationDisabled: quem avisa o cliente é o próprio site (e o Asaas não manda SMS/e-mail).
    ?? (await api('customers', 'POST', { name: d.nome, cpfCnpj: d.documento, notificationDisabled: true })).id;
  const vencimento = new Date(Date.now() + 3 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const p = await api('payments', 'POST', {
    customer: cliente, billingType: d.forma === 'pix' ? 'PIX' : 'CREDIT_CARD', dueDate: vencimento,
    description: d.descricao, externalReference: d.referencia,
    ...(d.parcelas === 1 ? { value: d.total } : { installmentCount: d.parcelas, totalValue: d.total }),
  });
  return { id: p.id as string, parcelamento: (p.installment as string) || null, url: p.invoiceUrl as string };
};

/** QR Code e "copia e cola" de uma cobrança Pix. */
export const qrPix = async (id: string): Promise<{ imagem: string; copiaECola: string }> => {
  const q = await api(`payments/${id}/pixQrCode`);
  return { imagem: `data:image/png;base64,${q.encodedImage}`, copiaECola: q.payload };
};

export type Cobranca = { asaas_id: string; asaas_parcelamento_id?: string | null };

const parcelasDe = async (c: Cobranca): Promise<any[]> =>
  c.asaas_parcelamento_id
    ? (await api(`payments?installment=${c.asaas_parcelamento_id}&limit=21`)).data
    : [await api(`payments/${c.asaas_id}`)];

const PAGOS = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'];

/** Pergunta ao Asaas se foi pago, conferindo também a referência e o valor. */
export const cobrancaPaga = async (c: Cobranca, referencia: string, total: number) => {
  const lista = (await parcelasDe(c)).filter((p) => !p.deleted);
  const soma = lista.reduce((s, p) => s + Math.round(p.value * 100), 0);
  return lista.length > 0 && soma === Math.round(total * 100)
    && lista.every((p) => p.externalReference === referencia)
    && lista.some((p) => PAGOS.includes(p.status));
};

export const cancelarCobranca = async (c: Cobranca) => {
  try {
    await api(c.asaas_parcelamento_id ? `installments/${c.asaas_parcelamento_id}` : `payments/${c.asaas_id}`, 'DELETE');
  } catch (e: any) { if (e.status !== 404) throw e; }
};
