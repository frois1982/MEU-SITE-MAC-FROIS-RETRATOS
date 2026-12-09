// Prévia da SELEÇÃO do cliente: reduzida e com a marca d'água gravada na própria imagem. Quem tirar print ou foto da tela
// leva a marca junto e uma foto sem resolução para imprimir ou postar. O download da entrega (já paga) não passa por aqui.
import sharp from 'sharp';

/** Lado maior da prévia da seleção, em pixels. Dá para escolher bem, mas não serve para impressão. */
export const LADO_DA_SELECAO = 1100;

/** Reduz o JPG (sem marca d'água: a marca foi retirada a pedido do Mac). Devolve outro JPG. */
export const marcarSelecao = async (jpg: Buffer): Promise<Buffer> =>
  sharp(jpg)
    .rotate() // respeita a orientação gravada na foto
    .resize({ width: LADO_DA_SELECAO, height: LADO_DA_SELECAO, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
