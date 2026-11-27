// Peças usadas pelas telas do painel /estudio.
export const api = async (acao: string, dados?: Record<string, unknown>, query = '') => {
  const r = await fetch(`/api/estudio?acao=${acao}${query}`, {
    method: dados ? 'POST' : 'GET',
    headers: dados ? { 'content-type': 'application/json' } : undefined,
    body: dados ? JSON.stringify(dados) : undefined,
    credentials: 'same-origin',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erro || `Erro ${r.status}`), { status: r.status });
  return j;
};

export const campo = 'w-full bg-zinc-950 border border-zinc-800 px-4 py-3 text-sm text-white focus:outline-none focus:border-[#d4a54a]';
export const botao = 'inline-flex items-center justify-center gap-2 bg-[#d4a54a] text-black px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#f0cf86] disabled:opacity-40';
export const botaoLinha = 'inline-flex items-center justify-center gap-2 border border-zinc-700 text-zinc-200 px-4 py-2.5 text-[11px] uppercase tracking-[0.15em] hover:border-[#d4a54a] hover:text-white disabled:opacity-40';

/** Link do WhatsApp a partir de um telefone brasileiro digitado de qualquer jeito. */
export const linkWhats = (fone?: string | null, texto = '') =>
  `https://wa.me/${fone ? '55' + String(fone).replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '') : ''}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;

const guardados = new Map<string, { url: string; ate: number }>();
/** O servidor gera um link novo a cada consulta; reaproveita o anterior (valem 3 h) para a imagem não recarregar. */
export const linkEstavel = (chave: string, url: string | null) => {
  const antigo = guardados.get(chave);
  if (antigo && antigo.ate > Date.now()) return antigo.url;
  if (url) guardados.set(chave, { url, ate: Date.now() + 2 * 3600_000 });
  return url;
};
