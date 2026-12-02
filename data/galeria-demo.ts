// Dados de DEMONSTRAÇÃO da galeria do cliente.
// Na versão final isto vem do banco de dados (cada galeria com suas fotos, pacote e preços).

/** Foto como a galeria usa: endereço grande (tela cheia) e miniatura. Na galeria real vêm do R2 por link assinado. */
export type FotoGaleria = { id: string; arquivo: string; alt: string; grande: string; mini: string };

/** Dados da galeria que a tela do cliente precisa (o demo e a galeria real usam o mesmo formato). */
export type DadosGaleria = {
  slug: string; cliente: string; titulo: string; data: string; prazo: string;
  fotosContratadas: number; faixas: FaixaPreco[]; capa?: string | null; real: boolean; bloqueada?: boolean;
  status?: string; entregaDias?: number; impressos?: boolean;
};

export type FaixaPreco = { de: number; ate: number; preco: number };

export type ProdutoOpcao = { id: string; nome: string; detalhe: string; preco: number };

export const GALERIA_DEMO = {
  slug: 'demo',
  cliente: 'Lisandra',
  titulo: 'Retratos · Projeto Liderança',
  data: 'Novembro de 2026',
  prazo: '30 de novembro',
  fotosContratadas: 6,
  // Tabela progressiva por foto extra (a mesma lógica do pacote "Expansão do Acervo").
  faixas: [
    { de: 1, ate: 4, preco: 40 },
    { de: 5, ate: 9, preco: 37 },
    { de: 10, ate: 19, preco: 35 },
    { de: 20, ate: 40, preco: 30 },
  ] as FaixaPreco[],
};

const LIS = 'Retrato profissional de uma mulher loira de terno branco, em estúdio';
const FRAN = 'Retrato profissional de uma mulher de cabelo escuro e ondulado, em estúdio';

export const FOTOS_DEMO: FotoGaleria[] = [
  ['lis-1191', LIS], ['lis-1270', LIS], ['fran-1618', FRAN], ['lis-1325', LIS],
  ['fran-1697', FRAN], ['lis-1389', LIS], ['fran-1807', FRAN], ['lis-1417', LIS],
  ['fran-1885', FRAN], ['lis-1461', LIS], ['fran-2251', FRAN], ['lis-1480', LIS],
  ['fran-2254', FRAN], ['lis-1493', LIS], ['fran-2480', FRAN], ['fran-2555', FRAN],
].map(([arquivo, alt]) => ({ id: arquivo, arquivo, alt, grande: src(arquivo, 1200), mini: src(arquivo, 800) }));

export function src(arquivo: string, w: 480 | 800 | 1200) { return `/retratos/${arquivo}-w_${w}.jpg`; }

export const DADOS_DEMO: DadosGaleria = {
  slug: 'demo', cliente: GALERIA_DEMO.cliente, titulo: GALERIA_DEMO.titulo, data: GALERIA_DEMO.data, prazo: GALERIA_DEMO.prazo,
  fotosContratadas: GALERIA_DEMO.fotosContratadas, faixas: GALERIA_DEMO.faixas, real: false,
};

// Produtos para levar para casa. Preços de exemplo: o Mac define os valores reais.
export const QUADRO_TAMANHOS: ProdutoOpcao[] = [
  { id: 'q30', nome: '30 × 45 cm', detalhe: 'Ideal para escritório e mesa de apoio', preco: 390 },
  { id: 'q50', nome: '50 × 75 cm', detalhe: 'O mais escolhido para sala e consultório', preco: 690 },
  { id: 'q70', nome: '70 × 105 cm', detalhe: 'Peça de destaque, presença de galeria', preco: 1190 },
];

export const QUADRO_ACABAMENTOS = [
  { id: 'preto', nome: 'Preto fosco', cor: '#111111', borda: '#2a2a2a' },
  { id: 'branco', nome: 'Branco acetinado', cor: '#efede8', borda: '#c9c4ba' },
  { id: 'madeira', nome: 'Madeira natural', cor: '#8a6a4a', borda: '#5e452e' },
  { id: 'dourado', nome: 'Dourado envelhecido', cor: '#b08d4f', borda: '#7a5f2f' },
  { id: 'nogueira', nome: 'Nogueira', cor: '#4b2e1d', borda: '#2f1c11' },
  { id: 'prata', nome: 'Prata', cor: '#b4b6b8', borda: '#7f8285' },
];

export const MINI_QUADROS: ProdutoOpcao[] = [
  { id: 'mini3', nome: 'Trio de mini-quadros', detalhe: '3 fotos · 20 × 20 cm', preco: 480 },
  { id: 'mini6', nome: 'Parede de mini-quadros', detalhe: '6 fotos · 20 × 20 cm', preco: 890 },
];

export const ALBUM: ProdutoOpcao = {
  id: 'album', nome: 'Álbum Assinatura', detalhe: 'Capa em couro · 20 páginas · 30 × 30 cm', preco: 1490,
};

/** O que o cliente montou na vitrine. As fotos e o nome da capa vão no detalhe do pedido, para a produção. */
export type Carrinho = {
  quadro?: { tamanho: string; acabamento: string; orientacao?: 'v' | 'h'; foto?: string };
  mini?: string;
  miniAcabamento?: string;
  miniFotos?: string[];
  album?: boolean;
  albumCapa?: { nome: string; comFoto: boolean; foto?: string };
};

// O texto vem do navegador: tira quebras de linha e símbolos estranhos e limita o tamanho.
const limpo = (v: unknown, max = 60) => String(v ?? '').replace(/[^\p{L}\p{N} .,&'’()_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Itens dos produtos (a mesma conta e o mesmo texto no navegador e no servidor). */
export const itensDosProdutos = (carrinho: Carrinho) => {
  const itens: { nome: string; detalhe: string; valor: number }[] = [];
  const moldura = (id?: string) => QUADRO_ACABAMENTOS.find((a) => a.id === id);
  const q = carrinho.quadro;
  if (q) {
    const t = QUADRO_TAMANHOS.find((x) => x.id === q.tamanho);
    const a = moldura(q.acabamento);
    if (t && a) {
      const deitado = q.orientacao === 'h';
      const medida = deitado ? t.nome.replace(/(\d+) × (\d+)/, '$2 × $1') : t.nome;
      const foto = limpo(q.foto);
      itens.push({ nome: `Quadro ${medida}`, detalhe: [`Moldura ${a.nome.toLowerCase()}`, deitado ? 'horizontal' : 'vertical', foto && `foto ${foto}`].filter(Boolean).join(' · '), valor: t.preco });
    }
  }
  if (carrinho.mini) {
    const m = MINI_QUADROS.find((x) => x.id === carrinho.mini);
    if (m) {
      const a = moldura(carrinho.miniAcabamento);
      const fotos = (Array.isArray(carrinho.miniFotos) ? carrinho.miniFotos : []).slice(0, 6).map((f) => limpo(f)).filter(Boolean);
      itens.push({ nome: m.nome, detalhe: [m.detalhe, a && `moldura ${a.nome.toLowerCase()}`, fotos.length && `fotos ${fotos.join(', ')}`].filter(Boolean).join(' · '), valor: m.preco });
    }
  }
  if (carrinho.album) {
    const c = carrinho.albumCapa;
    const nome = limpo(c?.nome, 28);
    const foto = limpo(c?.foto);
    itens.push({ nome: ALBUM.nome, detalhe: [ALBUM.detalhe, nome && `nome na capa: ${nome}`, c && (c.comFoto ? `capa com foto${foto ? ` ${foto}` : ''}` : 'capa só com o nome')].filter(Boolean).join(' · '), valor: ALBUM.preco });
  }
  return itens;
};

/** Preço por foto conforme a quantidade de extras (faixa progressiva). */
export const precoPorFoto = (extras: number, faixas: FaixaPreco[]) => {
  if (extras <= 0) return 0;
  const f = faixas.find((x) => extras >= x.de && extras <= x.ate) ?? faixas[faixas.length - 1];
  return f.preco;
};

/** Próxima faixa de desconto, para o incentivo "mais N fotos e cada uma sai por R$ X". */
export const proximaFaixa = (extras: number, faixas: FaixaPreco[]) => {
  const atual = precoPorFoto(extras, faixas);
  const prox = faixas.find((x) => x.de > extras && x.preco < (atual || Infinity));
  return prox ? { faltam: prox.de - extras, preco: prox.preco } : null;
};

export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 });
