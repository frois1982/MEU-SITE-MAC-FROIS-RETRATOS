/** Código curto do pedido (até 25 letras/números), que aparece na galeria, no painel e na cobrança do Asaas. */
export const codigoPedido = (cliente: string) =>
  (cliente.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) + Date.now().toString(36).toUpperCase()).slice(0, 25);

/** O item do pedido é um impresso (entra a etapa de produção)? */
export const ehImpresso = (nome: string) => /Quadro|mini|Álbum/i.test(nome);
