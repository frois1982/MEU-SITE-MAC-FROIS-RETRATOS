// Pix "copia e cola" (BR Code estático) com VALOR e CÓDIGO DO PEDIDO, no padrão do Banco Central (EMV QRCPS-MPM).
// O dinheiro cai direto na conta da chave configurada (Cora). Não há confirmação automática: o Mac confirma no painel.
// A chave NÃO fica no código: vem de VITE_PIX_CHAVE (arquivo .env.local no computador e variável de ambiente na Vercel).

export type ConfigPix = { chave: string; nome: string; cidade: string };

export const configPix = (): ConfigPix | null => {
  const env = (import.meta as any).env ?? {};
  const chave = (env.VITE_PIX_CHAVE ?? '').trim();
  if (!chave) return null;
  return {
    chave,
    nome: (env.VITE_PIX_NOME ?? 'MAC FROIS').trim(),
    cidade: (env.VITE_PIX_CIDADE ?? 'FLORIANOPOLIS').trim(),
  };
};

// Campos do BR Code aceitam só ASCII simples: tira acentos e limita o tamanho.
const limpar = (s: string, max: number) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .\-]/g, '').toUpperCase().slice(0, max);

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, '0')}${valor}`;

// CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF), exigido no campo 63.
const crc16 = (texto: string) => {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

/** Código do pedido usado como identificador do Pix (txid): até 25 letras/números. */
export const codigoPedido = (prefixo: string) =>
  (limpar(prefixo, 8).replace(/[^A-Z0-9]/g, '') + Date.now().toString(36).toUpperCase()).slice(0, 25);

export const gerarPixCopiaECola = (cfg: ConfigPix, valor: number, txid: string) => {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', cfg.chave);
  const corpo =
    campo('00', '01') +
    campo('26', conta) +
    campo('52', '0000') +
    campo('53', '986') +
    campo('54', valor.toFixed(2)) +
    campo('58', 'BR') +
    campo('59', limpar(cfg.nome, 25)) +
    campo('60', limpar(cfg.cidade, 15)) +
    campo('62', campo('05', txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) +
    '6304';
  return corpo + crc16(corpo);
};
