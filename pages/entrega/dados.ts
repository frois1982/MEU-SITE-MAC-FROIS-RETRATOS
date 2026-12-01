// Dados de DEMONSTRAÇÃO da Entrega (só no ambiente de teste). A entrega real vem do banco e da pasta do Drive.
import type { DadosEntrega, Foto } from './tipos';

const SALAS_BASE: [string, string, string[]][] = [
  ['Presença', 'O olhar que chega antes das palavras.', ['lis-1191', 'lis-1270', 'lis-1325', 'lis-1389', 'lis-1417', 'lis-1461', 'lis-1480', 'lis-1493']],
  ['Essência', 'Detalhes que só aparecem quando se está à vontade.', ['fran-1618', 'fran-1697', 'fran-1807', 'fran-1885', 'fran-2251', 'fran-2254', 'fran-2480', 'fran-2555']],
  ['Leveza', 'Confiança também sabe sorrir.', ['ela-2582', 'ela-2615', 'ela-2670', 'ela-2709', 'ela-2742']],
  ['Firmeza', 'Quando a postura conta a história.', ['ele-2781', 'ele-2788', 'ele-2805', 'ele-2825', 'ele-2873']],
];

let n = 0;
export const SALAS = SALAS_BASE.map(([nome, frase, arquivos], sala) => ({
  nome, frase,
  fotos: arquivos.map((a): Foto => ({
    id: a, sala, nome: `MacFrois_ProjetoLideranca_${String(++n).padStart(3, '0')}.jpg`,
    grande: `/retratos/${a}-w_1200.jpg`, mini: `/retratos/${a}-w_480.jpg`,
  })),
}));
export const FOTOS = SALAS.flatMap((s) => s.fotos);

const daqui = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();
export const DEMO: DadosEntrega = {
  cliente: 'Lisandra', titulo: 'Retratos · Projeto Liderança', salas: SALAS, fotos: FOTOS,
  dias: 15, ate: daqui(15), diasGuarda: 90, apagarEm: daqui(90), zips: null,
};
