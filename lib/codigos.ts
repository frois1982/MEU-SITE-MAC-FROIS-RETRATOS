// Casa os códigos que o cliente mandou (por WhatsApp, por exemplo) com os arquivos da galeria.

export type FotoCodigo = { id: string; arquivo: string };

const semExtensao = (s: string) => s.replace(/\.(jpe?g|png|webp)$/i, '');
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** O número da foto é o último grupo de dígitos do nome: "DSC_0123.jpg" → "123". */
export const numero = (s: string) => semExtensao(s).match(/(\d+)(?!.*\d)/)?.[1].replace(/^0+(?=\d)/, '') ?? null;

/**
 * Aceita números ("123, 0145 150") e nomes de arquivo, separados por linha, vírgula, ponto e vírgula ou espaço.
 * Um número que serve para mais de um arquivo não é marcado: fica em "duvidas" para o Mac escolher na tela.
 */
export const acharPorCodigos = (texto: string, fotos: FotoCodigo[]) => {
  const porNome = new Map<string, FotoCodigo>();
  const porNumero = new Map<string, FotoCodigo[]>();
  for (const f of fotos) {
    porNome.set(f.arquivo.toLowerCase(), f);
    porNome.set(semExtensao(f.arquivo).toLowerCase(), f);
    const n = numero(f.arquivo);
    if (n !== null) porNumero.set(n, [...(porNumero.get(n) ?? []), f]);
  }
  const ids = new Set<string>();
  const naoAchados: string[] = [];
  const duvidas: { codigo: string; arquivos: string[] }[] = [];
  // Nomes com espaços saem primeiro, inteiros: senão a data no meio do nome ("25 12 2026") viraria código.
  let resto = texto;
  for (const f of fotos.filter((x) => /\s/.test(x.arquivo)).sort((a, b) => b.arquivo.length - a.arquivo.length)) {
    const ext = f.arquivo.slice(semExtensao(f.arquivo).length);
    const nome = new RegExp(`(?<![\\p{L}\\p{N}])${escapar(semExtensao(f.arquivo))}(?:${escapar(ext)})?(?![\\p{L}\\p{N}])`, 'giu');
    resto = resto.replace(nome, () => { ids.add(f.id); return ','; });
  }
  for (const trecho of resto.split(/[\n,;]+/).map((t) => t.trim()).filter(Boolean)) {
    // Um nome de arquivo inteiro é conferido antes de separar por espaços.
    const inteiro = porNome.get(trecho.toLowerCase());
    if (inteiro && !/^\d+$/.test(trecho)) { ids.add(inteiro.id); continue; }
    for (const parte of trecho.split(/\s+/)) {
      const codigo = parte.replace(/^[^\p{L}\p{N}_]+|[^\p{L}\p{N})]+$/gu, '');
      if (!/\d/.test(codigo)) continue; // "foto", "e", "nº"
      const soNumero = /^\d+$/.test(codigo);
      const exato = soNumero ? undefined : porNome.get(codigo.toLowerCase());
      if (exato) { ids.add(exato.id); continue; }
      const candidatas = soNumero ? porNumero.get(codigo.replace(/^0+(?=\d)/, '')) ?? [] : [];
      if (candidatas.length === 1) ids.add(candidatas[0].id);
      else if (candidatas.length) duvidas.push({ codigo, arquivos: candidatas.map((c) => c.arquivo) });
      else naoAchados.push(codigo);
    }
  }
  return { ids: [...ids], naoAchados, duvidas };
};
