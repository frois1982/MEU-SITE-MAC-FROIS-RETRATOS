// Lembretes automáticos por e-mail ao cliente, uma vez por dia (/api/limpeza):
//  · um dia antes de o download das fotos terminar;
//  · um dia antes de os arquivos serem apagados (fim dos 90 dias).
// Cada lembrete é marcado no banco ANTES de sair (supabase/007_lembretes.sql): nunca vai duplicado. Se o envio falhar,
// a marca é desfeita e o próximo dia tenta de novo (enquanto o prazo ainda não passou).
import type { enviarEmailLembrete } from './email.js';
import { semTabela, type LinhaEntrega } from './entregas.js';

const HORA = 3_600_000;
/** Quem vence nas próximas 36 horas já recebe: com uma passada por dia, isso cobre "o dia anterior" sem deixar ninguém de fora. */
export const JANELA_HORAS = 36;

type Linha = LinhaEntrega & { lembrete_download_em?: string | null; lembrete_guarda_em?: string | null };
export type ServicosLembrete = {
  banco: any;
  configurado: () => boolean;
  enviar: typeof enviarEmailLembrete;
  origem: string;
};

export const enviarLembretes = async (s: ServicosLembrete, agora = Date.now()) => {
  const r = { download: 0, guarda: 0, semEmail: 0, falhas: 0, semColuna: false };
  if (!s.configurado()) return { ...r, desligado: true };
  const de = new Date(agora).toISOString(), ate = new Date(agora + JANELA_HORAS * HORA).toISOString();

  const tipos = [
    { tipo: 'download' as const, prazo: 'expira_em' as const, marca: 'lembrete_download_em' as const, estados: ['liberada'] },
    { tipo: 'guarda' as const, prazo: 'apagar_em' as const, marca: 'lembrete_guarda_em' as const, estados: ['liberada', 'encerrada'] },
  ];
  for (const t of tipos) {
    const { data, error } = await s.banco.from('entregas').select('*').in('status', t.estados).gt(t.prazo, de).lte(t.prazo, ate);
    if (semTabela(error)) continue;
    if (error) throw new Error(error.message);
    for (const linha of (data || []) as Linha[]) {
      if (!(t.marca in linha)) { r.semColuna = true; continue; }      // banco sem a coluna: não manda (mandaria todo dia)
      if (linha[t.marca]) continue;                                    // já avisado
      const { data: g } = await s.banco.from('galerias')
        .select('status, cliente_nome, cliente_email, titulo, slug, codigo_acesso').eq('id', linha.galeria_id).single();
      if (!g || g.status === 'arquivada') continue;
      if (!g.cliente_email) { r.semEmail++; continue; }
      // Reserva o envio: se duas execuções coincidirem, só uma passa daqui.
      const reserva = await s.banco.from('entregas').update({ [t.marca]: new Date(agora).toISOString() })
        .eq('galeria_id', linha.galeria_id).is(t.marca, null).select('galeria_id');
      if (reserva.error) { r.semColuna = true; continue; }
      if (!reserva.data?.length) continue;
      try {
        await s.enviar({
          tipo: t.tipo, para: g.cliente_email, nome: g.cliente_nome, titulo: g.titulo, ate: linha[t.prazo]!,
          link: t.tipo === 'download' ? `${s.origem}/galeria/${g.slug}${g.codigo_acesso ? `?acesso=${g.codigo_acesso}` : ''}` : undefined,
        });
        r[t.tipo]++;
      } catch (e: any) {
        r.falhas++;
        console.error('[lembrete]', t.tipo, linha.galeria_id, e.message);
        await s.banco.from('entregas').update({ [t.marca]: null }).eq('galeria_id', linha.galeria_id);
      }
    }
  }
  return r;
};
