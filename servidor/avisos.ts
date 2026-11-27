// Avisa o Mac por e-mail quando o cliente termina a escolha. Uma falha no aviso nunca atrapalha o cliente.
import { db } from './base.js';
import { enviarAvisoEstudio, emailConfigurado } from './email.js';

export const avisarSelecao = async (galeriaId: string, situacao: 'concluida' | 'falta_pagar') => {
  if (!emailConfigurado()) return;
  try {
    const banco = db();
    const [{ data: g }, { count }, { data: pedidos }] = await Promise.all([
      banco.from('galerias').select('cliente_nome, titulo, fotos_contratadas').eq('id', galeriaId).single(),
      banco.from('selecoes').select('foto_id', { count: 'exact', head: true }).eq('galeria_id', galeriaId),
      banco.from('pedidos').select('total, status').eq('galeria_id', galeriaId).neq('status', 'cancelado').order('criado_em', { ascending: false }).limit(1),
    ]);
    if (!g) return;
    await enviarAvisoEstudio({
      situacao, cliente: g.cliente_nome, titulo: g.titulo, escolhidas: count || 0, contratadas: g.fotos_contratadas,
      total: Number(pedidos?.[0]?.total || 0),
      link: `${(process.env.SITE_URL || 'https://www.macfrois.com.br').replace(/\/$/, '')}/estudio/${galeriaId}`,
    });
  } catch (e: any) { console.error('[aviso]', e.message); }
};
