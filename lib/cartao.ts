// Preço no cartão com a taxa do Asaas repassada ao cliente (usado no servidor e na tela).
export type Percentuais = { avista: number; ate6: number; ate12: number };
export type TaxasCartao = {
  fixa: number;                 // R$ por venda
  normal: Percentuais;
  promo: Percentuais | null;
  promoAte: string | null;      // 'AAAA-MM-DD', último dia da promoção
};
export type OpcaoCartao = { parcelas: number; parcela: number; total: number };

const PARCELA_MINIMA = 5; // R$

/** Quanto cobrar em cada opção para o Mac receber o valor do pedido depois da taxa. */
export const opcoesCartao = (valor: number, taxas: TaxasCartao, agora = new Date()): OpcaoCartao[] => {
  if (!(valor > 0)) return [];
  const hoje = agora.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const t = taxas.promo && taxas.promoAte && hoje <= taxas.promoAte ? taxas.promo : taxas.normal;
  const lista: OpcaoCartao[] = [];
  for (let n = 1; n <= 12; n++) {
    const pct = (n === 1 ? t.avista : n <= 6 ? t.ate6 : t.ate12) / 100;
    const bruto = Math.ceil(((valor + taxas.fixa) / (1 - pct)) * 100 - 1e-6); // em centavos
    const parcela = Math.ceil(bruto / n); // parcelas iguais, sem sobra na última
    if (n > 1 && parcela < PARCELA_MINIMA * 100) break;
    lista.push({ parcelas: n, parcela: parcela / 100, total: (parcela * n) / 100 });
  }
  return lista;
};

/** Confere CPF (11 dígitos) ou CNPJ (14) pelos dígitos verificadores. */
export const documentoValido = (bruto: string) => {
  const d = bruto.replace(/\D/g, '');
  if (!(d.length === 11 || d.length === 14) || /^(\d)\1+$/.test(d)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) {
      const peso = d.length === 11 ? n + 1 - i : ((n - 1 - i) % 8) + 2;
      soma += Number(d[i]) * peso;
    }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return digito(d.length - 2) === Number(d[d.length - 2]) && digito(d.length - 1) === Number(d[d.length - 1]);
};
