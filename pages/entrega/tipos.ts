// O que a tela da Entrega precisa (a demonstração e a entrega real usam o mesmo formato).
export type Foto = { id: string; nome: string; grande: string; mini: string; sala: number; baixar?: string };
export type Sala = { nome: string; frase: string; fotos: Foto[] };
export type Zip = { nome: string; tamanho: number; url: string };
export type DadosEntrega = {
  cliente: string; titulo: string; salas: Sala[]; fotos: Foto[];
  dias: number; ate: string; diasGuarda: number; apagarEm: string;
  /** null = demonstração (a pasta é montada no navegador). */
  zips: Zip[] | null;
};

/** Formato que /api/galeria devolve quando a entrega está no ar. */
export type EntregaDaApi = {
  encerrada: false; liberadaEm: string; ate: string; apagarEm: string; zips: Zip[];
  fotos: { id: string; nome: string; sala: string; grande: string; mini: string; baixar: string }[];
};

const DIA = 86_400_000;

export const montarEntrega = (e: EntregaDaApi, cliente: string, titulo: string): DadosEntrega => {
  const nomes = [...new Set(e.fotos.map((f) => f.sala))];
  const salas = nomes.map((nome, sala): Sala => ({
    nome: nome || (nomes.length > 1 ? 'Retratos' : ''), frase: '',
    fotos: e.fotos.filter((f) => f.sala === nome).map((f) => ({ id: f.id, nome: f.nome, grande: f.grande, mini: f.mini, baixar: f.baixar, sala })),
  }));
  return {
    cliente, titulo, salas, fotos: salas.flatMap((s) => s.fotos),
    dias: Math.max(1, Math.round((Date.parse(e.ate) - Date.parse(e.liberadaEm)) / DIA)), ate: e.ate,
    diasGuarda: Math.round((Date.parse(e.apagarEm) - Date.parse(e.liberadaEm)) / DIA), apagarEm: e.apagarEm,
    zips: e.zips,
  };
};
