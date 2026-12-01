// Gera o desenho repetido da marca d'água (servidor/marca-dagua-dados.ts). Rode de novo só se quiser mudar o desenho:
//   node scripts/gerar-marca.mjs
// O desenho vira uma imagem (PNG) guardada no código: o servidor não precisa de fontes para aplicá-la.
import sharp from 'sharp';
import fs from 'node:fs';

const L = 440, A = 290;                        // tamanho de um ladrilho
const texto = (x, y) => `
  <g transform="rotate(-28 ${x} ${y})" font-family="Georgia, 'Times New Roman', serif" font-style="italic" text-anchor="middle">
    <text x="${x}" y="${y}" font-size="38" letter-spacing="3" fill="none" stroke="#000" stroke-opacity="0.20" stroke-width="2.5" paint-order="stroke">Mac Frois</text>
    <text x="${x}" y="${y}" font-size="38" letter-spacing="3" fill="#fff" fill-opacity="0.40">Mac Frois</text>
    <text x="${x}" y="${y + 22}" font-size="11" letter-spacing="5" font-family="Arial, sans-serif" font-style="normal" fill="#fff" fill-opacity="0.38" stroke="#000" stroke-opacity="0.18" stroke-width="1.5" paint-order="stroke">FOTOGRAFIA</text>
  </g>`;
// Fileiras alternadas ("tijolo"): as metades que saem da borda se completam ao repetir o ladrilho.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}">
  ${texto(L / 2, A * 0.30)}${texto(0, A * 0.80)}${texto(L, A * 0.80)}
</svg>`;
const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
fs.writeFileSync('servidor/marca-dagua-dados.ts',
  `// Gerado por scripts/gerar-marca.mjs. Não edite à mão.\nexport const LADRILHO_L = ${L};\nexport const LADRILHO_A = ${A};\nexport const LADRILHO_PNG_BASE64 =\n  '${png.toString('base64')}';\n`);
fs.writeFileSync('public/marca-dagua.png', png);
console.log('ladrilho', L + 'x' + A, png.length, 'bytes');
