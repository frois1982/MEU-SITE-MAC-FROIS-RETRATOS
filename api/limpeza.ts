// Rotina diária (Vercel Cron, ver vercel.json, 09h no horário de Brasília): manda os lembretes e apaga as cópias de exibição com mais de 90 dias de entrega.
// Não precisa de senha para ser segura: só remove o que o banco marca como vencido e devolve apenas contagens.
// Se CRON_SECRET existir na Vercel, passa a exigir esse código (a Vercel o envia sozinha).
import { db, apagarArquivos } from '../servidor/base.js';
import { limparVencidas } from '../servidor/entregas-painel.js';
import { enviarLembretes } from '../servidor/lembretes.js';
import { enviarEmailLembrete, emailConfigurado } from '../servidor/email.js';

export const config = { runtime: 'nodejs' };

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  const segredo = process.env.CRON_SECRET;
  if (segredo && req.headers.authorization !== `Bearer ${segredo}`) return res.status(401).json({ erro: 'Não autorizado.' });
  try {
    // Lembretes primeiro: quem está a um dia de perder as fotos é avisado antes de qualquer limpeza.
    // Uma falha aqui não impede a limpeza (e vice-versa).
    const origem = (process.env.SITE_URL || 'https://www.macfrois.com.br').replace(/\/+$/, '');
    const lembretes = await enviarLembretes({ banco: db(), configurado: emailConfigurado, enviar: enviarEmailLembrete, origem })
      .catch((e: any) => { console.error('[lembretes]', e.message); return { erro: true }; });
    const r = await limparVencidas({ banco: db(), apagarArquivos });
    // Erro 500 deixa a falha visível nos registros da Vercel.
    return res.status(r.falhas ? 500 : 200).json({ ...r, lembretes });
  } catch (e: any) {
    console.error('[limpeza]', e.message);
    return res.status(500).json({ erro: 'A limpeza falhou.' });
  }
}
