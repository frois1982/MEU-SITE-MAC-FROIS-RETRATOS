// Cálculo do pedido NO SERVIDOR: o navegador só diz o que o cliente escolheu; preço e total vêm daqui.
import {
  precoPorFoto, QUADRO_TAMANHOS, QUADRO_ACABAMENTOS, MINI_QUADROS, ALBUM, type FaixaPreco,
} from '../data/galeria-demo.js';

export type CarrinhoPedido = {
  quadro?: { tamanho: string; acabamento: string };
  mini?: string;
  album?: boolean;
};

export type ItemCalculado = { nome: string; detalhe: string; valor: number };

/**
 * somenteImpressos: pedido de quadros e álbum feito depois da entrega. Não tem pacote nem fotos extras:
 * só os produtos escolhidos (pode vir vazio, e quem chama recusa).
 */
export const calcularPedido = (selecionadas: number, contratadas: number, faixas: FaixaPreco[], carrinho: CarrinhoPedido, somenteImpressos = false) => {
  const itens: ItemCalculado[] = somenteImpressos ? [] : [{ nome: `Pacote ${contratadas} fotos`, detalhe: 'Já contratado', valor: 0 }];
  const extras = somenteImpressos ? 0 : Math.max(0, selecionadas - contratadas);
  if (extras) {
    const p = precoPorFoto(extras, faixas);
    itens.push({ nome: `${extras} foto${extras > 1 ? 's' : ''} extra${extras > 1 ? 's' : ''}`, detalhe: `R$ ${p} cada`, valor: extras * p });
  }
  if (carrinho.quadro) {
    const t = QUADRO_TAMANHOS.find((x) => x.id === carrinho.quadro!.tamanho);
    const a = QUADRO_ACABAMENTOS.find((x) => x.id === carrinho.quadro!.acabamento);
    if (t && a) itens.push({ nome: `Quadro ${t.nome}`, detalhe: `Moldura ${a.nome.toLowerCase()}`, valor: t.preco });
  }
  if (carrinho.mini) {
    const m = MINI_QUADROS.find((x) => x.id === carrinho.mini);
    if (m) itens.push({ nome: m.nome, detalhe: m.detalhe, valor: m.preco });
  }
  if (carrinho.album) itens.push({ nome: ALBUM.nome, detalhe: ALBUM.detalhe, valor: ALBUM.preco });
  const total = itens.reduce((s, i) => s + i.valor, 0);
  return { itens, total };
};
