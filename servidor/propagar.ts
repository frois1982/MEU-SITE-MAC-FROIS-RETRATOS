// O cadastro do cliente manda: ao editar em Clientes, nome e contatos passam para as galerias dele.

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Troca o nome antigo pelo novo dentro do título, só como palavra inteira ("Ana" não mexe em "Banana"). */
export const tituloComNome = (titulo: string, antigo: string, novo: string) => {
  const velho = (antigo || '').trim();
  // Título que já traz o nome novo fica como está (evita "Ana Paula Paula").
  if (!velho || velho === novo || titulo.includes(novo)) return titulo;
  return titulo.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapar(velho)}(?![\\p{L}\\p{N}])`, 'gu'), () => novo);
};

/**
 * Atualiza as galerias ligadas ao cliente. O endereço do link (slug) não muda, para não quebrar o que já foi enviado.
 * Devolve quantas galerias foram atualizadas.
 */
export const atualizarGaleriasDoCliente = async (
  banco: any, clienteId: string, c: { nome: string | null; email: string | null; whatsapp: string | null },
) => {
  const { data, error } = await banco.from('galerias').select('id, cliente_nome, titulo').eq('cliente_id', clienteId);
  if (error) throw new Error(error.message);
  for (const g of data || []) {
    const r = await banco.from('galerias').update({
      cliente_nome: c.nome, cliente_email: c.email, cliente_whatsapp: c.whatsapp,
      titulo: tituloComNome(String(g.titulo || ''), g.cliente_nome, String(c.nome)),
    }).eq('id', g.id);
    if (r.error) throw new Error(r.error.message);
  }
  return (data || []).length;
};
