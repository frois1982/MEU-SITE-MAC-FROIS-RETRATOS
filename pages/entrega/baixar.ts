import { criarZip } from './zip';
import type { Foto } from './tipos';

const salvar = (url: string, nome: string) => {
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
};

/** Uma foto: o download começa direto, sem abrir outra página. Na entrega real vem o original, do Drive. */
export const baixarFoto = (f: Foto) => salvar(f.baixar ?? f.grande, f.nome);

/**
 * Várias fotos em sequência. Os originais vêm de outro endereço (Drive): cada um num quadro escondido,
 * para um download não cancelar o anterior.
 */
export const baixarUmaDeVarias = (f: Foto) => {
  if (!f.baixar) return baixarFoto(f);
  const quadro = document.createElement('iframe');
  quadro.hidden = true; quadro.src = f.baixar;
  document.body.appendChild(quadro);
  setTimeout(() => quadro.remove(), 120_000);
};

/** Todas em um único arquivo ZIP, já dentro de uma pasta organizada por sala. */
export const baixarPasta = async (fotos: Foto[], pastaDaSala: (f: Foto) => string, andamento: (feitas: number) => void) => {
  const pronto: { nome: string; dados: Uint8Array }[] = [];
  for (const f of fotos) {
    const r = await fetch(f.grande);
    if (!r.ok) throw new Error(`Não consegui baixar ${f.nome}`);
    pronto.push({ nome: `Mac Frois - Suas Fotos/${pastaDaSala(f)}/${f.nome}`, dados: new Uint8Array(await r.arrayBuffer()) });
    andamento(pronto.length);
  }
  const url = URL.createObjectURL(criarZip(pronto));
  salvar(url, 'Mac Frois - Suas Fotos.zip');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
