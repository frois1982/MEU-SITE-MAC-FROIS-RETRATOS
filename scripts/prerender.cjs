// Pós-build: gera um HTML por rota com title/description/canonical/OG corretos,
// para que o Google veja os metadados certos sem depender de JavaScript.
// Roda depois do "vite build" (ver package.json).
const fs = require('fs');
const path = require('path');

const BASE = 'https://www.macfrois.com.br';
const DIST = path.join(__dirname, '../dist');
const POSTS = path.join(__dirname, '../public/posts');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const LP = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/fotografo-corporativo.json'), 'utf-8'));
const FAM = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/ensaio-familia.json'), 'utf-8'));
const PRAIAS = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/ensaio-familia-praias.json'), 'utf-8'));
const FAM_FAQ = [...FAM.faq, ...PRAIAS.faq];
const SEO = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/home-seo.json'), 'utf-8'));
const CENAS = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/home-cenas.json'), 'utf-8'));
const SOBRE = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/sobre.json'), 'utf-8'));
const TITULOS = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/titulos-seo.json'), 'utf-8'));

const WPP = '(48) 99623-1894';
const ESTATICO = {
  '/portfolio': () => '<main><h1>Portfólio de retratos corporativos em Florianópolis</h1>' +
    '<p>Retratos corporativos, fotografia de marca pessoal, ensaios de família e de casal feitos por Mac Frois no estúdio do Estreito e em locações de Florianópolis e região.</p>' +
    '<p>Cada imagem nasce de um briefing: quem você é, para quem você fala e o que a foto precisa dizer. Navegue pelas categorias Corporativo, Retratos e Artístico e clique em qualquer foto para ampliar.</p>' +
    '<h2>Quer um retrato assim?</h2><p>Veja como funciona a <a href="/fotografo-corporativo-florianopolis">sessão de retrato corporativo em Florianópolis</a>, os <a href="/servicos">projetos e pacotes</a> ou o <a href="/ensaio-de-familia-florianopolis">ensaio de família</a>. Para agendar, fale pelo <a href="/contato">contato</a>.</p></main>',
  '/sobre': () => `<main><h1>${esc(SOBRE.h1)}</h1><p>${esc(SOBRE.intro)}</p>` + SOBRE.secoes.map((x) => `<h2>${esc(x.h2)}</h2>` + x.paragrafos.map((t) => `<p>${esc(t)}</p>`).join('')).join('') + '<p><a href="/portfolio">Ver portfólio</a> · <a href="/servicos">Projetos</a> · <a href="/contato">Contato</a></p></main>',
  '/servicos': () => '<main><h1>Autoridade em Imagem</h1>' +
    '<p>Fotografia corporativa para profissionais que querem ser reconhecidos como referência, em Florianópolis, SC.</p>' +
    '<h2>Fotografia corporativa</h2><p>Sessões focadas, de 1 a 3 horas, em estúdio ou locação externa, com fotos tratadas para LinkedIn, site, Google Meu Negócio e redes sociais. Pacotes a partir de R$ 890. Veja <a href="/fotografo-corporativo-florianopolis">como funciona a sessão do fotógrafo corporativo em Florianópolis</a>.</p>' +
    '<h2>Projeto Da Vinci</h2><p>Projeto de posicionamento de imagem com cinco encontros: análise e dossiê inicial, criação de movimento, definição de arquétipo, alinhamento da sessão e sessão fotográfica de 3 horas.</p>' +
    '<h2>Projeto Michelangelo</h2><p>Imersão completa com oito encontros: os cinco do Da Vinci, sessão fotográfica de 6 horas e três calls de acompanhamento depois da entrega.</p>' +
    `<h2>Quanto custa?</h2><p>Os Projetos Da Vinci e Michelangelo têm proposta personalizada, depois de uma conversa sobre seus objetivos. Fale com Mac Frois pelo WhatsApp ${WPP}. Atendimento presencial em Florianópolis, contrato e nota fiscal em todos os projetos; pagamento via Pix, cartão em até 12x ou transferência.</p></main>`,
  '/produtos': () => '<main><h1>Cursos e Produtos</h1>' +
    '<p>Cursos digitais de Mac Frois para fotógrafos e criadores de conteúdo que querem resultados reais, com acesso imediato pela Hotmart.</p>' +
    '<h2>Retratos que Vendem</h2><p>Curso completo de fotografia de retratos corporativos. Para quem quer aprender do zero ou evoluir como profissional: técnicas de iluminação, câmera, lente, posicionamento e como fechar clientes de alto valor com a sua fotografia. <a href="/retratos-que-vendem">Ver o curso Retratos que Vendem</a>.</p>' +
    '<h2>Iluminação Profissional</h2><p>Minicurso gravado com 4 módulos e 15 aulas para quem grava vídeos, aulas e conteúdo e quer usar a luz com a janela e o celular, sem estúdio e sem equipamento caro. Os princípios valem para vídeo e para foto. Investimento de R$ 97, com garantia de 7 dias. <a href="/metodo-frois/minicurso.html">Ver o minicurso Iluminação Profissional</a>.</p>' +
    '<h2>Retratos pelo Celular</h2><p>Em breve: um curso para criar retratos profissionais usando apenas o smartphone. Para ser avisado do lançamento, fale com Mac Frois pelo WhatsApp (48) 99623-1894.</p>' +
    '<p>Prefere ser fotografado? Veja os <a href="/servicos">projetos e pacotes de retrato corporativo em Florianópolis</a> ou o <a href="/portfolio">portfólio</a>.</p></main>',
  '/contato': () => '<main><h1>Contato: agende sua sessão de retratos em Florianópolis</h1>' +
    '<p>Fale com Mac Frois para agendar uma sessão de retrato corporativo, ensaio de família ou ensaio de casal, ou para pedir a proposta de um projeto de posicionamento de imagem.</p>' +
    `<h2>Onde fica o estúdio</h2><p>Rua Fúlvio Aducci, 757, sala 201, Estreito, Florianópolis, SC.</p>` +
    `<h2>Como falar</h2><p>WhatsApp e telefone: ${WPP}. E-mail: contato@macfrois.com.br. Ou preencha o formulário desta página, com nome, telefone, e-mail, o tipo de projeto e uma mensagem.</p>` +
    '<h2>Já foi fotografado por aqui?</h2><p>Conte como foi a sua experiência: <a href="https://g.page/r/CRUJqKRkYwEEEAE/review">avaliar o estúdio no Google</a>.</p>' +
    '<p>Antes de falar, você pode ver o <a href="/portfolio">portfólio</a>, os <a href="/servicos">projetos e pacotes</a> ou as <a href="/blog">dúvidas respondidas no blog</a>.</p></main>',
  '/blog': () => {
    const lista = JSON.parse(fs.readFileSync(path.join(POSTS, 'index.json'), 'utf-8'));
    const vistos = new Set();
    return '<main><h1>Blog: fotografia, imagem e marca pessoal</h1>' +
      '<p>Artigos de Mac Frois sobre retrato corporativo, posicionamento de imagem, marca pessoal e ensaios de família para profissionais, executivos e famílias de Florianópolis, SC.</p>' +
      lista.filter((m) => !vistos.has(m.slug) && vistos.add(m.slug)).map((m) => `<article><h2><a href="/blog/${m.slug}">${esc(m.title)}</a></h2><p>${esc(m.excerpt || '')}</p></article>`).join('') + '</main>';
  },
};
const PAGINAS = [
  // A Jornada é a página inicial ("/"): mantém o título e a descrição de busca da home de sempre.
  { rota: '/', title: SEO.titulo, desc: SEO.description, jornada: true },
  { rota: '/ensaio-de-familia-florianopolis', title: FAM.title, desc: FAM.description, fam: true },
  { rota: '/fotografo-corporativo-florianopolis', title: LP.title, desc: LP.description, lp: true },
  { rota: '/portfolio', title: 'Portfólio de Retratos Corporativos | Mac Frois', desc: 'Portfólio de Mac Frois: retratos corporativos, marca pessoal, ensaios de família e de casal em Florianópolis. Veja os trabalhos e agende sua sessão.' },
  { rota: '/sobre', title: SOBRE.title, desc: SOBRE.description, sobre: true },
  { rota: '/servicos', title: 'Projetos de retrato corporativo em Florianópolis | Mac Frois', desc: 'Fotografia corporativa e projetos estrategicos de imagem em Florianopolis, SC. Pacotes a partir de R$890.' },
  { rota: '/produtos', title: 'Produtos Digitais | Mac Frois — Cursos de Fotografia', desc: 'Cursos digitais de fotografia por Mac Frois. Iluminacao Profissional e Retratos que Vendem disponíveis agora no Hotmart.' },
  { rota: '/blog', title: 'Blog | Mac Frois — Fotografia, Imagem e Marca Pessoal', desc: 'Artigos sobre fotografia corporativa, posicionamento de imagem, marca pessoal e estratégias para profissionais e executivos em Florianópolis, SC.' },
  { rota: '/contato', title: 'Contato | Mac Frois — Fotógrafo Corporativo em Florianópolis', desc: 'Entre em contato com Mac Frois para agendar sua sessão de retratos corporativos em Florianópolis, SC. WhatsApp (48) 99623-1894.' },
];

function aplicar(html, { title, desc, url, image, type, jsonld, corpo }) {
  const t = esc(title), d = esc(desc), u = esc(url);
  html = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${u}$2`)
    .replace(/(<meta property="og:type" content=")[^"]*(")/, `$1${type || 'website'}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${u}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${d}$2`);
  if (image) {
    html = html
      .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${esc(image)}$2`)
      .replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${esc(image)}$2`);
  }
  if (jsonld) html = html.replace('</head>', `  <script type="application/ld+json">${JSON.stringify(jsonld)}</script>\n</head>`);
  if (corpo) html = html.replace('<div id="root"></div>', `<div id="root">${corpo}</div>`);
  return html;
}

function gravar(rota, html) {
  const dir = path.join(DIST, rota);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf-8');
}

function descricaoPost(p, limpar) {
  let txt = limpar(p.content || p.excerpt || '').replace(/\s+/g, ' ').trim();
  if (txt.toLowerCase().startsWith(p.title.toLowerCase())) txt = txt.slice(p.title.length).trim();
  if (txt.length <= 158) return txt;
  return txt.slice(0, 155).replace(/\s+\S*$/, '').replace(/[.,;:\s]+$/, '') + '...';
}

function isoData(br) { return br.split('/').reverse().join('-'); }

let base = fs.readFileSync(path.join(DIST, 'index.html'), 'utf-8');

// Na página inicial o CSS principal vai para dentro do próprio HTML (~10 KB compactados): o navegador pinta o texto
// assim que recebe a página, sem esperar um segundo pedido de rede só pelos estilos. Medido: celular 79 -> 100.
// As páginas internas ficam com o CSS em arquivo à parte: lá embutir engorda o HTML sem ganho (medido: nota igual ou 2 pontos menor).
let baseInicio = base;
const linkCss = base.match(/<link rel="stylesheet"[^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/);
if (linkCss) {
  const css = fs.readFileSync(path.join(DIST, linkCss[1]), 'utf-8');
  baseInicio = base.replace(linkCss[0], () => `<style>${css}</style>`);
}
let n = 0;

for (const p of PAGINAS) {
  let extra = {};
  if (p.jornada) {
    extra.jsonld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: SEO.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
    // A abertura vem já formatada, com as mesmas classes e a mesma estrutura que o React monta (Layout + Jornada):
    // o texto aparece na primeira pintura e, quando o React assume, nada muda de lugar nem de aparência.
    extra.corpo = '<div class="min-h-screen bg-black flex flex-col"><main class="flex-grow pt-24 md:pt-0"><main class="jr-root"><header class="jr-hero"><div class="jr-hero-texto relative z-10 max-w-2xl mx-auto text-center">' +
      `<p class="text-[10px] uppercase tracking-[0.4em] text-gold-500">${esc(SEO.eyebrow)}</p>` +
      `<h1 class="mt-6 text-3xl sm:text-5xl text-white leading-tight">${esc(SEO.h1)}</h1>` +
      `<p class="mt-6 text-sm sm:text-base text-zinc-100 leading-relaxed">${esc(SEO.intro)}</p>` +
      `<p class="mt-6 text-[11px] uppercase tracking-[0.2em] text-zinc-300">${SEO.links.map((l) => `<a href="${l.to}" class="underline underline-offset-4 hover:text-gold-400">${esc(l.label)}</a>`).join('<span class="text-zinc-600"> · </span>')}</p>` +
      `<p class="mt-10 text-[10px] uppercase tracking-[0.3em] text-zinc-500 jr-pulso">${esc(SEO.rolar)}</p></div></header>` +
      '<section class="relative px-6 py-24 bg-zinc-950 text-zinc-300 text-center">' +
      Object.values(CENAS).map((c) => `<h2>${esc(c.titulo.join(' '))}</h2><p>${esc(c.frase)}</p>${c.linhas.map((l) => `<p>${esc(l)}</p>`).join('')}<p><a href="${c.link.to}">${esc(c.link.label)}</a></p>`).join('') +
      `<h2>${esc(SEO.arquetipos.h2)}</h2><p>${esc(SEO.arquetipos.abertura)}</p>` +
      SEO.arquetipos.blocos.map((b) => `<h3>${esc(b.h3)}</h3><p>${esc(b.p)}</p>`).join('') +
      `<h2>Perguntas sobre as sessões e os arquétipos</h2>${SEO.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}` +
      `<h2>${esc(SEO.convite.h2)}</h2><p>${esc(SEO.convite.texto)}</p><p><a href="${SEO.convite.quiz}">${esc(SEO.convite.botao)}</a></p><p>${esc(SEO.convite.aviso)}</p>` +
      '<nav><a href="/portfolio">Portfólio</a> · <a href="/servicos">Serviços</a> · <a href="/fotografo-corporativo-florianopolis">Fotógrafo corporativo em Florianópolis</a> · ' +
      '<a href="/ensaio-de-familia-florianopolis">Ensaio de família em Florianópolis</a> · <a href="/blog">Blog</a> · <a href="/contato">Contato</a></nav></section></main></main></div>';
  }
  if (p.lp) {
    extra.jsonld = { '@context': 'https://schema.org', '@graph': [
      { '@type': 'FAQPage', mainEntity: LP.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      { '@type': 'Service', name: 'Fotografia corporativa em Florianópolis', serviceType: 'Fotografia corporativa e retrato executivo',
        description: LP.description, url: BASE + '/fotografo-corporativo-florianopolis', provider: { '@id': BASE + '/#negocio' },
        areaServed: ['Florianópolis', 'São José', 'Palhoça', 'Biguaçu'].map((n) => ({ '@type': 'City', name: n })),
        hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Pacotes de fotografia corporativa',
          itemListElement: LP.pacotes.map((k) => {
            const m = /R\$\s*([\d.]+)/.exec(k.rotulo);  // preço só quando divulgado; os demais são sob consulta
            return { '@type': 'Offer', ...(m ? { priceCurrency: 'BRL', price: m[1].replace('.', '') } : {}), itemOffered: { '@type': 'Service', name: `Retrato corporativo ${k.nome}` } };
          }) } },
    ] };
    extra.corpo = `<main><h1>${esc(LP.h1)}</h1><p>${esc(LP.intro)}</p>` +
      LP.secoes.map((x) => `<h2>${esc(x.h2)}</h2>${x.paragrafos.map((t) => `<p>${esc(t)}</p>`).join('')}${x.lista ? `<ul>${x.lista.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}${x.links ? `<ul>${x.links.map((l) => `<li><a href="${l.href}">${esc(l.label)}</a></li>`).join('')}</ul>` : ''}`).join('') +
      `<h2>Pacotes de fotografia corporativa</h2>` +
      LP.pacotes.map((k) => `<h3>${esc(k.nome)}: ${esc(k.rotulo)}</h3><ul>${k.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('') +
      LP.faq.map((f) => `<h2>${esc(f.q)}</h2><p>${esc(f.a)}</p>`).join('') + '</main>';
  }
  if (p.fam) {
    const ofertas = [
      ...FAM.packages.map((k) => ({ nome: `Ensaio de família ${k.nome}`, preco: k.preco })),
      ...FAM.alemDoTempo.contratos.map((k) => ({ nome: k.nome, preco: k.preco })),
    ];  // preço só quando divulgado; os demais são sob consulta
    extra.jsonld = { '@context': 'https://schema.org', '@graph': [
      { '@type': 'FAQPage', mainEntity: FAM_FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      { '@type': 'Service', name: 'Ensaio fotográfico de família em Florianópolis', serviceType: 'Fotografia de família',
        provider: { '@id': BASE + '/#negocio' }, areaServed: { '@type': 'City', name: 'Florianópolis' },
        hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Pacotes de ensaio de família',
          itemListElement: ofertas.map((o) => ({ '@type': 'Offer', ...(o.preco ? { priceCurrency: 'BRL', price: String(o.preco) } : {}), itemOffered: { '@type': 'Service', name: o.nome } })) } },
    ] };
    extra.corpo = `<main><h1>${esc(FAM.h1)}</h1><p>${esc(FAM.intro)}</p>` +
      FAM.packages.map((k) => `<h2>${esc(k.nome)}: ${esc(k.precoRotulo)}</h2><ul>${k.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('') +
      (FAM.secoes || []).map((x) => `<h2>${esc(x.h2)}</h2>${(x.paragrafos || []).map((q) => `<p>${esc(q)}</p>`).join('')}${x.lista ? `<ul>${x.lista.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}${x.links ? `<ul>${x.links.map((l) => `<li><a href="${l.to}">${esc(l.label)}</a></li>`).join('')}</ul>` : ''}`).join('') +
      `<h2>${esc(PRAIAS.h2)}</h2><p>${esc(PRAIAS.intro)}</p>` +
      PRAIAS.secoes.map((x) => `<h3>${esc(x.h2)}</h3>${(x.paragrafos || []).map((t) => `<p>${esc(t)}</p>`).join('')}${x.lista ? `<ul>${x.lista.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}`).join('') +
      PRAIAS.praias.map((x) => `<h3>${esc(x.h)}</h3>${x.p.map((t) => `<p>${esc(t)}</p>`).join('')}${x.link ? `<p><a href="${x.link}">${esc(x.nome)}</a></p>` : ''}`).join('') +
      FAM_FAQ.map((f) => `<h2>${esc(f.q)}</h2><p>${esc(f.a)}</p>`).join('') + '</main>';
  }
  if (p.sobre) extra.jsonld = { '@context': 'https://schema.org', '@type': 'ProfilePage', mainEntity: { '@type': 'Person', name: 'Mac Frois', jobTitle: 'Fotógrafo retratista', url: BASE + '/sobre', image: BASE + '/sobre/mac-frois-1080.webp', workLocation: { '@type': 'City', name: 'Florianópolis' }, sameAs: ['https://instagram.com/froisretratista', 'https://youtube.com/@macfroiss', 'https://www.amazon.com.br/dp/B0HQ4XGDYY'] } };
  if (ESTATICO[p.rota]) extra.corpo = ESTATICO[p.rota]();
  gravar(p.rota, aplicar(p.jornada ? baseInicio : base, { title: p.title, desc: p.desc, url: BASE + p.rota, ...extra }));
  n++;
}

// Páginas de destino genéricas (data/paginas/*.json): casal, praias, advogados, médicos.
const DIR_LP = path.join(__dirname, '../data/paginas');
for (const arq of fs.readdirSync(DIR_LP).filter((f) => f.endsWith('.json'))) {
  const D = JSON.parse(fs.readFileSync(path.join(DIR_LP, arq), 'utf-8'));
  const sv = D.servico;
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'FAQPage', mainEntity: D.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    { '@type': 'Service', name: sv.nome, serviceType: sv.tipo, provider: { '@id': BASE + '/#negocio' },
      areaServed: { '@type': 'City', name: 'Florianópolis' },
      hasOfferCatalog: { '@type': 'OfferCatalog', name: sv.catalogo,
        itemListElement: D.pacotes.map((k) => ({ '@type': 'Offer', ...(k.preco ? { priceCurrency: 'BRL', price: String(k.preco) } : {}),
          itemOffered: { '@type': 'Service', name: `${sv.prefixo} ${k.nome}` } })) } },
  ] };
  const corpo = `<main><h1>${esc(D.h1)}</h1><p>${esc(D.intro)}</p>` +
    (D.galeria || []).map((g) => `<img src="${esc(g.src)}" alt="${esc(g.alt)}">`).join('') +
    D.secoes.map((x) => `<h2>${esc(x.h2)}</h2>${(x.paragrafos || []).map((t) => `<p>${esc(t)}</p>`).join('')}${x.lista ? `<ul>${x.lista.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}`).join('') +
    (D.praias ? D.praias.map((x) => `<h2>${esc(x.h)}</h2>${x.p.map((t) => `<p>${esc(t)}</p>`).join('')}${x.link ? `<p><a href="${x.link}">${esc(x.nome)}</a></p>` : ''}`).join('') : '') +
    `<h2>${esc(D.pacotesTitulo)}</h2>` +
    D.pacotes.map((k) => `<h3>${esc(k.nome)}: ${esc(k.rotulo)}</h3><ul>${k.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('') +
    D.extras.map((e) => `<p>${esc(e)}</p>`).join('') +
    D.faq.map((f) => `<h2>${esc(f.q)}</h2><p>${esc(f.a)}</p>`).join('') +
    `<p>${D.links.map((l) => `<a href="${l.to}">${esc(l.label)}</a>`).join(' · ')}</p></main>`;
  gravar(D.rota, aplicar(base, { title: D.title, desc: D.description, url: BASE + D.rota, jsonld, corpo }));
  n++;
}

(async () => {
  // lib/richtext.js é ESM (compartilhado com o React); aqui entra por import dinâmico.
  const { isRich, parseBlocks, blocksToHtml, inlineToHtml, plainText } = await import('../lib/richtext.js');
  const { tituloSeo } = await import('../lib/tituloSeo.js');
  const manifesto = JSON.parse(fs.readFileSync(path.join(POSTS, 'index.json'), 'utf-8'));
  const vistos = new Set();
  for (const m of manifesto) {
    if (vistos.has(m.slug)) continue;
    vistos.add(m.slug);
    const arq = path.join(POSTS, `${m.slug}.json`);
    if (!fs.existsSync(arq)) { console.warn(`AVISO: ${m.slug}.json não existe`); continue; }
    const p = JSON.parse(fs.readFileSync(arq, 'utf-8'));
    const url = `${BASE}/blog/${p.slug}`;
    const imagem = p.imageUrl && p.imageUrl.startsWith('/') ? BASE + p.imageUrl : p.imageUrl;
    const rico = isRich(p.content);
    // posts antigos (texto puro) seguem exatamente como antes; só o modo rico remove a marcação
    // Posts no formato rico: a primeira linha do conteúdo é o resumo escrito para ser a meta description.
    const resumoRico = rico ? plainText((p.content || '').split(/\n{2,}/)[0]).replace(/\s+/g, ' ').trim() : '';
    const desc = rico && resumoRico.length >= 70 && resumoRico.length <= 170
      ? resumoRico
      : descricaoPost(p, rico ? plainText : (t) => t);
    const blogPosting = {
      '@context': 'https://schema.org', '@type': 'BlogPosting',
      headline: p.title, description: desc, image: imagem,
      datePublished: isoData(p.date), dateModified: isoData(p.date),
      mainEntityOfPage: url,
      author: { '@type': 'Person', name: 'Mac Frois', url: BASE },
      publisher: { '@type': 'Organization', name: 'Mac Frois' },
    };
    const faqHtml = (p.faq && p.faq.length)
      ? `<section><h2 id="perguntas-frequentes">Perguntas frequentes</h2>${p.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${inlineToHtml(f.a)}</p>`).join('')}</section>`
      : '';
    const faqLd = (p.faq && p.faq.length)
      ? { '@context': 'https://schema.org', '@type': 'FAQPage',
          mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: plainText(f.a) } })) }
      : null;
    const jsonld = faqLd ? [blogPosting, faqLd] : blogPosting;
    const corpo = rico
      ? `<article><h1>${esc(p.title)}</h1><p>${esc(p.date)}</p>${blocksToHtml(parseBlocks(p.content))}${faqHtml}</article>`
      : `<article><h1>${esc(p.title)}</h1><p>${esc(p.date)}</p><div style="white-space:pre-wrap">${esc(p.content)}</div></article>`;
    gravar(`/blog/${p.slug}`, aplicar(base, { title: tituloSeo(p.slug, p.title, TITULOS), desc, url, image: imagem, type: 'article', jsonld, corpo }));
    n++;
  }
  console.log(`Prerender: ${n} páginas geradas em dist/`);
})();
