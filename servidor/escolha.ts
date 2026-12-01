// "O cliente já escolheu": o Mac registra a escolha no painel e a galeria vai direto para a entrega.
// Nenhum e-mail é enviado e nenhum pedido é criado: fotos extras são combinadas por fora.

export class EscolhaRecusada extends Error {
  constructor(public status: number, mensagem: string) { super(mensagem); }
}

type Servicos = {
  banco: any;
  /** Cancela a cobrança em aberto; devolve false se ela já tinha sido paga. */
  descartarCobranca: (pedido: any) => Promise<boolean>;
  /** Campos de senha de acesso para uma galeria que ainda não tem. */
  novaSenha: () => Record<string, unknown>;
};

const exigir = (r: { error: { message: string } | null }) => {
  if (r.error) throw new EscolhaRecusada(500, r.error.message);
};

export const registrarEscolha = async (galeriaId: string, corpo: any, s: Servicos) => {
  if (!Array.isArray(corpo.fotos) || !corpo.fotos.every((i: unknown) => typeof i === 'string')) throw new EscolhaRecusada(400, 'Lista de fotos inválida.');
  const escolhidas = [...new Set<string>(corpo.fotos)];
  // Seguir sem marcar nenhuma foto precisa ser pedido de propósito.
  if (!escolhidas.length && corpo.sem_marcar !== true) throw new EscolhaRecusada(400, 'Marque as fotos escolhidas.');

  const { data: g } = await s.banco.from('galerias').select('id, status, codigo_acesso').eq('id', galeriaId).single();
  if (!g) throw new EscolhaRecusada(404, 'Galeria não encontrada.');
  if (g.status !== 'rascunho' && g.status !== 'enviada') throw new EscolhaRecusada(409, 'A escolha desta galeria já está fechada. Para mudar, use “Reabrir para o cliente alterar”.');

  const fotos = await s.banco.from('fotos').select('id').eq('galeria_id', galeriaId).limit(5000);
  exigir(fotos);
  const daGaleria = new Set((fotos.data || []).map((f: any) => f.id));
  if (!daGaleria.size) throw new EscolhaRecusada(400, 'Envie as fotos antes de registrar a escolha.');
  if (!escolhidas.every((i) => daGaleria.has(i))) throw new EscolhaRecusada(400, 'Há foto que não é desta galeria. Atualize a página.');

  // Pedido em aberto deixa de valer. Se o cliente acabou de pagar, nada é alterado.
  const abertos = await s.banco.from('pedidos').select('*').eq('galeria_id', galeriaId).eq('status', 'aguardando_pagamento');
  exigir(abertos);
  for (const p of abertos.data || []) {
    let livre: boolean;
    try { livre = await s.descartarCobranca(p); }
    catch (e: any) { throw new EscolhaRecusada(502, e.message); }
    if (!livre) throw new EscolhaRecusada(409, 'O cliente acabou de pagar um pedido desta galeria. Atualize a página e confira.');
    exigir(await s.banco.from('pedidos').update({ status: 'cancelado' }).eq('id', p.id).eq('status', 'aguardando_pagamento'));
  }

  // "Seguir sem marcar" mantém o que o cliente já tinha marcado.
  if (escolhidas.length) {
    // Primeiro grava as novas e só depois tira as que sobraram: uma falha no meio não apaga a escolha.
    exigir(await s.banco.from('selecoes').upsert(escolhidas.map((foto_id) => ({ galeria_id: galeriaId, foto_id })), { onConflict: 'galeria_id,foto_id', ignoreDuplicates: true }));
    const atuais = await s.banco.from('selecoes').select('foto_id').eq('galeria_id', galeriaId).limit(5000);
    exigir(atuais);
    const ficam = new Set(escolhidas);
    const sobras = (atuais.data || []).map((x: any) => x.foto_id).filter((i: string) => !ficam.has(i));
    for (let i = 0; i < sobras.length; i += 100) {
      exigir(await s.banco.from('selecoes').delete().eq('galeria_id', galeriaId).in('foto_id', sobras.slice(i, i + 100)));
    }
  }

  // A entrega usa o mesmo link: ele precisa de senha mesmo que a galeria nunca tenha sido liberada.
  exigir(await s.banco.from('galerias').update({ status: 'selecao_finalizada', ...(g.codigo_acesso ? {} : s.novaSenha()) }).eq('id', galeriaId));
  return { ok: true, escolhidas: escolhidas.length };
};
