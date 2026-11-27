// Cadastro de clientes do estúdio (usado só pelo painel).
import { db } from './base.js';

const texto = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max) || null;
/** Só os números do telefone, sem o 55 do Brasil: serve para reconhecer o mesmo contato. */
export const soNumeros = (v: unknown) => String(v ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');

export const dadosCliente = (c: any) => ({
  nome: texto(c.nome, 120),
  whatsapp: texto(c.whatsapp, 30),
  email: texto(c.email, 160)?.toLowerCase() ?? null,
  empresa: texto(c.empresa, 120),
  cidade: texto(c.cidade, 80),
  observacoes: texto(c.observacoes, 2000),
});

/** Procura um cliente já cadastrado pelo e-mail ou pelo telefone (nunca só pelo nome: há homônimos). */
export const acharCliente = async (d: { email?: string | null; whatsapp?: string | null }, ignorarId?: string) => {
  const { data, error } = await db().from('clientes').select('*');
  if (error) throw new Error(error.message);
  const email = String(d.email || '').trim().toLowerCase();
  const fone = soNumeros(d.whatsapp);
  return (data || []).find((c: any) => c.id !== ignorarId && (
    (!!email && String(c.email || '').toLowerCase() === email) || (fone.length >= 10 && soNumeros(c.whatsapp) === fone)
  )) ?? null;
};

/**
 * Cliente de uma galeria nova: usa o escolhido na lista; senão reconhece pelo contato; senão cadastra.
 * No cliente já existente, só completa o que estava em branco.
 */
export const clienteDaGaleria = async (escolhido: string, d: { nome: string; email?: string | null; whatsapp?: string | null }) => {
  const banco = db();
  const atual: any = escolhido
    ? (await banco.from('clientes').select('*').eq('id', escolhido).maybeSingle()).data
    : await acharCliente(d);
  if (atual) {
    const faltando: Record<string, string> = {};
    if (!atual.email && d.email) faltando.email = d.email.trim().toLowerCase();
    if (!atual.whatsapp && d.whatsapp) faltando.whatsapp = d.whatsapp.trim();
    if (Object.keys(faltando).length) await banco.from('clientes').update(faltando).eq('id', atual.id);
    return atual.id as string;
  }
  const { data, error } = await banco.from('clientes').insert(dadosCliente(d)).select('id').single();
  if (error) throw new Error(error.message);
  return data.id as string;
};
