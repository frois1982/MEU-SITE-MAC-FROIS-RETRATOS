// ZIP simples (sem compressão: JPG já é comprimido) para o protótipo juntar as fotos em uma pasta.
const TABELA = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (d: Uint8Array) => {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = TABELA[(c ^ d[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const bytes = (...campos: [number, 2 | 4][]) => {
  const v = new DataView(new ArrayBuffer(campos.reduce<number>((s, c) => s + c[1], 0)));
  let p = 0;
  for (const [n, t] of campos) { if (t === 2) v.setUint16(p, n, true); else v.setUint32(p, n, true); p += t; }
  return new Uint8Array(v.buffer);
};

export const criarZip = (arquivos: { nome: string; dados: Uint8Array }[]) => {
  const partes: BlobPart[] = [], indice: BlobPart[] = [];
  let posicao = 0, tamanhoIndice = 0;
  for (const a of arquivos) {
    const nome = new TextEncoder().encode(a.nome), crc = crc32(a.dados), n = a.dados.length;
    const local = bytes([0x04034b50, 4], [20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [n, 4], [n, 4], [nome.length, 2], [0, 2]);
    const central = bytes([0x02014b50, 4], [20, 2], [20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [n, 4], [n, 4],
      [nome.length, 2], [0, 2], [0, 2], [0, 2], [0, 2], [0, 4], [posicao, 4]);
    partes.push(local as BlobPart, nome as BlobPart, a.dados as BlobPart);
    indice.push(central as BlobPart, nome as BlobPart);
    posicao += local.length + nome.length + n;
    tamanhoIndice += central.length + nome.length;
  }
  const fim = bytes([0x06054b50, 4], [0, 2], [0, 2], [arquivos.length, 2], [arquivos.length, 2], [tamanhoIndice, 4], [posicao, 4], [0, 2]);
  return new Blob([...partes, ...indice, fim as BlobPart], { type: 'application/zip' });
};
