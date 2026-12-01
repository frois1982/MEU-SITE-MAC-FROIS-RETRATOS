/** Prazo de produção dos impressos, em dias a contar do pagamento aprovado. Aparece no e-mail e na tela de confirmação. */
export const PRAZO_PRODUCAO_DIAS = { quadro: 15, mini: 15, album: 45 } as const;

/** Prazo em dias do item do pedido (pelo nome); null se não for um impresso. */
export const prazoDoItem = (nome: string): number | null => {
  if (/álbum|album/i.test(nome)) return PRAZO_PRODUCAO_DIAS.album;
  if (/mini/i.test(nome)) return PRAZO_PRODUCAO_DIAS.mini;
  if (/quadro/i.test(nome)) return PRAZO_PRODUCAO_DIAS.quadro;
  return null;
};
