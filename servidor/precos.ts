// Cálculo do pedido NO SERVIDOR: o navegador só diz o que o cliente escolheu; preço e total vêm daqui.
import {
  precoPorFoto, itensDosProdutos, type FaixaPreco, type Carrinho,
} from '../data/galeria-demo.js';

export type CarrinhoPedido = Carrinho;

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
  itens.push(...itensDosProdutos(carrinho));
  const total = itens.reduce((s, i) => s + i.valor, 0);
  return { itens, total };
};
