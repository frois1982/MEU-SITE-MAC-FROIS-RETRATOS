// Quadros e álbum depois da entrega + lembretes por e-mail. Tudo simulado: nenhum banco, pagamento ou e-mail de verdade.
// Uso: node ferramentas/entrega-drive/testar-impressos.cjs
const path = require('path'), assert = require('assert'), esbuild = require('esbuild');
const raiz = path.join(__dirname, '../..');
const rodarModulo = (texto) => { const m = { exports: {} }; new Function('module', 'exports', 'require', texto)(m, m.exports, require); return m.exports; };

/** Banco de mentira com o que estes trechos usam do Supabase. */
const bancoFalso = (tabelas) => ({
  tabelas,
  from(nome) {
    let acao = 'ler', dados, maximo = Infinity, cabeca = false; const filtros = [];
    const rodar = () => {
      const t = (tabelas[nome] ||= []), achadas = t.filter((l) => filtros.every((f) => f(l)));
      if (acao === 'insert') { const n = { id: `${nome}-${t.length + 1}`, ...dados }; t.push(n); return { data: [structuredClone(n)], error: null }; }
      if (acao === 'update') { achadas.forEach((l) => Object.assign(l, dados)); return { data: structuredClone(achadas), error: null }; }
      return { data: cabeca ? null : structuredClone(achadas.slice(0, maximo)), count: achadas.length, error: null };
    };
    const um = async () => { const r = rodar(); return r.error ? r : { data: r.data[0] ?? null, error: null }; };
    const q = {
      select: (_c, o) => { if (o?.head) cabeca = true; return q; }, order: () => q, limit: (n) => { maximo = n; return q; }, single: um, maybeSingle: um,
      eq: (k, v) => { filtros.push((l) => l[k] === v); return q; }, neq: (k, v) => { filtros.push((l) => l[k] !== v); return q; },
      in: (k, v) => { filtros.push((l) => v.includes(l[k])); return q; },
      gt: (k, v) => { filtros.push((l) => l[k] != null && l[k] > v); return q; }, lte: (k, v) => { filtros.push((l) => l[k] != null && l[k] <= v); return q; },
      is: (k, v) => { filtros.push((l) => (l[k] ?? null) === v); return q; },
      insert: (d) => { acao = 'insert'; dados = d; return q; }, update: (d) => { acao = 'update'; dados = d; return q; },
      then: (ok, nao) => Promise.resolve(rodar()).then(ok, nao),
    };
    return q;
  },
});

const BASE_FALSA = `
  export const db = () => globalThis.__banco;
  export const linkLeitura = async (c) => 'https://fotos.invalid/' + c;
  export const chaveFoto = (g, t, a) => g + '/' + t + '/' + a;
  export const lerSessao = () => ({ g: 'g1' }); export const criarSessao = () => 'x'; export const cookie = () => ''; export const conferirSenha = () => true;
  export const erro = (res, s, m) => res.status(s).json({ erro: m });`;
const ASAAS_FALSO = `
  export const asaasConfigurado = () => globalThis.__asaas === true;
  export const cobrancaPaga = async () => globalThis.__paga === true;
  export const cancelarCobranca = async () => {}; export const taxasCartao = async () => ({}); export const criarCobranca = async () => ({ id: 'cob1' }); export const qrPix = async () => ({});`;
const compilar = async (arq) => rodarModulo((await esbuild.build({
  entryPoints: [path.join(raiz, arq)], bundle: true, platform: 'node', format: 'cjs', write: false, external: ['sharp'],
  plugins: [{ name: 'falsos', setup(b) {
    b.onResolve({ filter: /(^\.\/base\.js$)|(servidor\/base\.js$)/ }, () => ({ path: 'base', namespace: 'falsa' }));
    b.onResolve({ filter: /asaas\.js$/ }, () => ({ path: 'asaas', namespace: 'falsa' }));
    b.onLoad({ filter: /.*/, namespace: 'falsa' }, (a) => ({ contents: a.path === 'base' ? BASE_FALSA : ASAAS_FALSO, loader: 'js' }));
  } }],
})).outputFiles[0].text);

const casos = []; const caso = (nome, fn) => casos.push([nome, fn]);
const HORA = 3_600_000, agora = Date.parse('2026-12-10T12:00:00Z');
const iso = (ms) => new Date(ms).toISOString();

// ——— Prazos e preço ———
caso('prazos de produção: quadro 25, mini-quadros 25, álbum 30; o resto não tem prazo', async () => {
  const { prazoDoItem } = await compilar('lib/producao.ts');
  assert.equal(prazoDoItem('Quadro 50 × 75 cm'), 25); assert.equal(prazoDoItem('Trio de mini-quadros'), 25);
  assert.equal(prazoDoItem('Parede de mini-quadros'), 25); assert.equal(prazoDoItem('Álbum Assinatura'), 30);
  assert.equal(prazoDoItem('Pacote 10 fotos'), null); assert.equal(prazoDoItem('3 fotos extras'), null);
});
caso('pedido só de impressos: sem pacote e sem fotos extras', async () => {
  const { calcularPedido } = await compilar('servidor/precos.ts');
  const faixas = [{ de: 1, ate: 999, preco: 100 }];
  const comum = calcularPedido(12, 5, faixas, { album: true });
  assert.ok(comum.itens.some((i) => /Pacote/.test(i.nome)));
  const so = calcularPedido(12, 5, faixas, { album: true, quadro: { tamanho: 'q50', acabamento: 'preto' } }, true);
  assert.ok(!so.itens.some((i) => /Pacote|extra/.test(i.nome)), JSON.stringify(so.itens)); assert.equal(so.itens.length, 2);
  assert.equal(so.total, so.itens.reduce((s, i) => s + i.valor, 0)); assert.ok(so.total > 0);
  assert.equal(calcularPedido(12, 5, faixas, {}, true).itens.length, 0);
});

caso('detalhe do pedido: horizontal, moldura, fotos e nome da capa chegam inteiros (e sem símbolos estranhos)', async () => {
  const { calcularPedido } = await compilar('servidor/precos.ts');
  const { itens } = calcularPedido(5, 5, [{ de: 1, ate: 99, preco: 1 }], {
    quadro: { tamanho: 'q70', acabamento: 'nogueira', orientacao: 'h', foto: 'MAC_1234 (2).jpg' },
    mini: 'mini3', miniAcabamento: 'prata', miniFotos: ['a-1.jpg', 'b-2.jpg', 'c<3>.jpg'],
    album: true, albumCapa: { nome: 'João & Ana\nSouza', comFoto: false },
  }, true);
  assert.equal(itens[0].nome, 'Quadro 105 × 70 cm');
  assert.equal(itens[0].detalhe, 'Moldura nogueira · horizontal · foto MAC_1234 (2).jpg');
  assert.ok(itens[1].detalhe.endsWith('moldura prata · fotos a-1.jpg, b-2.jpg, c3.jpg'), itens[1].detalhe);
  assert.ok(itens[2].detalhe.endsWith('nome na capa: João & AnaSouza · capa só com o nome'), itens[2].detalhe);
});

// ——— API da galeria do cliente ———
const galeria = async (extra = {}, entrega = { status: 'liberada', expira_em: iso(Date.now() + 5 * 24 * HORA) }, asaas = false) => {
  const api = (await compilar('api/galeria.ts')).default;
  const banco = bancoFalso({
    galerias: [{ id: 'g1', slug: 'zz-cliente', status: 'entregue', senha_hash: null, cliente_nome: 'ZZ Cliente', cliente_email: 'cli@teste.invalid', titulo: 'T', fotos_contratadas: 5, faixas: [{ de: 1, ate: 999, preco: 100 }], ...extra }],
    fotos: [], selecoes: [{ galeria_id: 'g1', foto_id: 'a' }], pedidos: [], entregas: entrega ? [{ galeria_id: 'g1', arquivos: [], ...entrega }] : [],
  });
  globalThis.__banco = banco; globalThis.__asaas = asaas;
  const chamar = async (acao, corpo = {}) => {
    let status = 200, saida; const res = { setHeader() {}, status(s) { status = s; return res; }, json(j) { saida = j; return res; }, send(j) { saida = j; return res; } };
    await api({ method: 'POST', query: { acao }, body: { slug: 'zz-cliente', ...corpo }, cookies: {}, headers: { host: 'x' } }, res);
    return { status, saida };
  };
  return { banco, chamar };
};
const CARRINHO = { carrinho: { quadro: { tamanho: 'q50', acabamento: 'preto' }, album: true } };

caso('entregue com download aberto: o cliente monta um pedido só de quadros e álbum', async () => {
  const { banco, chamar } = await galeria();
  const r = await chamar('pedido', CARRINHO);
  assert.equal(r.status, 200, JSON.stringify(r.saida));
  assert.ok(r.saida.itens.every((i) => /Quadro|Álbum/.test(i.nome)), JSON.stringify(r.saida.itens)); assert.ok(r.saida.total > 0);
  assert.equal(banco.tabelas.pedidos.length, 1); assert.equal(banco.tabelas.pedidos[0].status, 'aguardando_pagamento');
  assert.equal(banco.tabelas.galerias[0].status, 'entregue', 'a galeria continua entregue');
  // Muda o carrinho: o mesmo pedido em aberto é atualizado, não duplicado.
  const r2 = await chamar('pedido', { carrinho: { album: true } });
  assert.equal(r2.status, 200); assert.equal(banco.tabelas.pedidos.length, 1); assert.equal(r2.saida.itens.length, 1);
});
caso('entregue: pedido vazio, seleção e download vencido são recusados', async () => {
  let g = await galeria();
  let r = await g.chamar('pedido', { carrinho: {} }); assert.equal(r.status, 400); assert.equal(g.banco.tabelas.pedidos.length, 0);
  r = await g.chamar('selecionar', { foto_id: 'a', marcada: false }); assert.equal(r.status, 409); assert.equal(g.banco.tabelas.selecoes.length, 1);
  g = await galeria({}, { status: 'liberada', expira_em: iso(Date.now() - HORA) });
  r = await g.chamar('pedido', CARRINHO); assert.equal(r.status, 409); assert.equal(g.banco.tabelas.pedidos.length, 0);
  g = await galeria({}, { status: 'encerrada', expira_em: iso(Date.now() + 9 * 24 * HORA) });
  assert.equal((await g.chamar('pedido', CARRINHO)).status, 409);
  g = await galeria({}, null); assert.equal((await g.chamar('pedido', CARRINHO)).status, 409, 'sem entrega registrada');
});
caso('seleção finalizada (ainda sem entrega) continua bloqueada para novos pedidos', async () => {
  const g = await galeria({ status: 'selecao_finalizada' }); assert.equal((await g.chamar('pedido', CARRINHO)).status, 409);
});
caso('entregue: "concluir" um pedido pago não mexe no estado da galeria', async () => {
  const g = await galeria(); g.banco.tabelas.pedidos.push({ id: 'p1', galeria_id: 'g1', codigo: 'ZZ-1', status: 'pago', itens: [], total: 10 });
  assert.equal((await g.chamar('concluir', { codigo: 'ZZ-1' })).status, 200); assert.equal(g.banco.tabelas.galerias[0].status, 'entregue');
  assert.equal((await g.chamar('concluir', { codigo: 'ZZ-9' })).status, 404);
});

// ——— Pagamento aprovado: confirmação única por e-mail ———
caso('pagamento aprovado: um e-mail ao cliente com os prazos e um aviso ao estúdio, uma única vez', async () => {
  const { sincronizarCobranca } = await compilar('servidor/pagamentos.ts');
  const fetchReal = global.fetch, chaveReal = process.env.BREVO_API_KEY;
  process.env.BREVO_API_KEY = 'chave'; process.env.AVISO_EMAIL = 'estudio@teste.invalid';
  const enviados = []; global.fetch = async (url, o) => { enviados.push(JSON.parse(o.body)); return { ok: true }; };
  try {
    const itens = [{ nome: 'Quadro 50 × 75 cm', detalhe: 'Moldura preto fosco', valor: 690 }, { nome: 'Álbum Assinatura', detalhe: '30 páginas', valor: 1490 }];
    const g = await galeria({}, undefined, true);
    const pedido = { id: 'p1', galeria_id: 'g1', codigo: 'ZZ-IMP', status: 'aguardando_pagamento', asaas_id: 'cob1', cobranca_total: 2180, total: 2180, itens };
    g.banco.tabelas.pedidos.push(pedido);
    globalThis.__paga = false; assert.equal(await sincronizarCobranca({ ...pedido }), false); assert.equal(enviados.length, 0);
    globalThis.__paga = true; assert.equal(await sincronizarCobranca({ ...pedido }), true);
    assert.equal(g.banco.tabelas.galerias[0].status, 'entregue'); assert.equal(g.banco.tabelas.pedidos[0].status, 'pago');
    const [cliente, estudio] = enviados;
    assert.equal(enviados.length, 2); assert.equal(cliente.to[0].email, 'cli@teste.invalid'); assert.equal(estudio.to[0].email, 'estudio@teste.invalid');
    assert.ok(cliente.textContent.includes('produção em até 25 dias') && cliente.textContent.includes('produção em até 30 dias'), cliente.textContent);
    assert.ok(cliente.htmlContent.includes('ZZ-IMP')); assert.ok(estudio.subject.includes('pagou quadros'));
    // A tela e o aviso do Asaas chegam juntos: a segunda chamada vê o pedido já pago e não manda de novo.
    assert.equal(await sincronizarCobranca({ ...pedido }), true); assert.equal(enviados.length, 2);
    // Pedido pago sem cliente_email: só o estúdio é avisado.
    const h = await galeria({ cliente_email: null }, undefined, true); enviados.length = 0;
    const p2 = { ...pedido, id: 'p2', status: 'aguardando_pagamento' }; h.banco.tabelas.pedidos.push(p2);
    await sincronizarCobranca({ ...p2 }); assert.equal(enviados.length, 1); assert.equal(enviados[0].to[0].email, 'estudio@teste.invalid');
  } finally { global.fetch = fetchReal; process.env.BREVO_API_KEY = chaveReal ?? ''; }
});
caso('seleção comum paga antes da entrega continua fechando a seleção, sem e-mail de impressos', async () => {
  const { sincronizarCobranca } = await compilar('servidor/pagamentos.ts');
  const fetchReal = global.fetch, chaveReal = process.env.BREVO_API_KEY; process.env.BREVO_API_KEY = '';
  const enviados = []; global.fetch = async (u, o) => { enviados.push(JSON.parse(o.body)); return { ok: true }; };
  try {
    const g = await galeria({ status: 'enviada' }, undefined, true);
    const p = { id: 'p1', galeria_id: 'g1', codigo: 'ZZ-1', status: 'aguardando_pagamento', asaas_id: 'c', cobranca_total: 100, total: 100, itens: [{ nome: 'Quadro 30 × 45 cm', detalhe: '', valor: 390 }] };
    g.banco.tabelas.pedidos.push(p); globalThis.__paga = true;
    assert.equal(await sincronizarCobranca({ ...p }), true);
    assert.equal(g.banco.tabelas.galerias[0].status, 'selecao_finalizada'); assert.equal(enviados.length, 0);
  } finally { global.fetch = fetchReal; process.env.BREVO_API_KEY = chaveReal ?? ''; }
});

// ——— Lembretes ———
const lembretes = async () => {
  const { enviarLembretes } = await compilar('servidor/lembretes.ts');
  const mandados = [];
  const rodar = (banco, extra = {}) => enviarLembretes({ banco, configurado: () => true, origem: 'https://site.invalid', enviar: async (d) => { mandados.push(d); }, ...extra }, agora);
  const novo = (entregas, galerias) => bancoFalso({ entregas, galerias });
  return { mandados, rodar, novo };
};
const GAL = [{ id: 'g1', status: 'entregue', cliente_nome: 'ZZ Ana', cliente_email: 'ana@teste.invalid', titulo: 'T', slug: 'zz-ana', codigo_acesso: 'ABC' },
  { id: 'g2', status: 'entregue', cliente_nome: 'ZZ Sem', cliente_email: null, titulo: 'T', slug: 'zz-sem', codigo_acesso: null }];
const linha = (id, extra) => ({ galeria_id: id, status: 'liberada', arquivos: [], expira_em: iso(agora + 20 * 24 * HORA), apagar_em: iso(agora + 90 * 24 * HORA), lembrete_download_em: null, lembrete_guarda_em: null, ...extra });

caso('lembrete do fim do download: só quem vence em até 36 h, uma única vez, com o link', async () => {
  const l = await lembretes();
  const banco = l.novo([linha('g1', { expira_em: iso(agora + 30 * HORA) }), linha('g2', { expira_em: iso(agora + 30 * HORA) }),
    linha('g3', { expira_em: iso(agora + 3 * 24 * HORA) }), linha('g4', { expira_em: iso(agora - HORA) })], [...GAL, { ...GAL[0], id: 'g3' }, { ...GAL[0], id: 'g4' }]);
  const r = await l.rodar(banco);
  assert.equal(r.download, 1); assert.equal(r.semEmail, 1); assert.equal(l.mandados.length, 1);
  assert.deepEqual([l.mandados[0].tipo, l.mandados[0].para, l.mandados[0].link], ['download', 'ana@teste.invalid', 'https://site.invalid/galeria/zz-ana?acesso=ABC']);
  assert.ok(banco.tabelas.entregas[0].lembrete_download_em);
  await l.rodar(banco); assert.equal(l.mandados.length, 1, 'no dia seguinte não repete');
});
caso('lembrete dos 90 dias: um dia antes de apagar, sem link, também para entrega já encerrada', async () => {
  const l = await lembretes();
  const banco = l.novo([linha('g1', { status: 'encerrada', expira_em: iso(agora - 70 * 24 * HORA), apagar_em: iso(agora + 20 * HORA) })], GAL);
  const r = await l.rodar(banco);
  assert.equal(r.guarda, 1); assert.equal(r.download, 0); assert.equal(l.mandados[0].tipo, 'guarda'); assert.equal(l.mandados[0].link, undefined);
  await l.rodar(banco); assert.equal(l.mandados.length, 1);
});
caso('lembretes: envio que falha desfaz a marca e tenta de novo; galeria arquivada e sem coluna não recebem', async () => {
  const l = await lembretes();
  const banco = l.novo([linha('g1', { expira_em: iso(agora + 10 * HORA) })], GAL);
  let r = await l.rodar(banco, { enviar: async () => { throw new Error('Brevo fora do ar'); } });
  assert.equal(r.falhas, 1); assert.equal(banco.tabelas.entregas[0].lembrete_download_em, null);
  r = await l.rodar(banco); assert.equal(r.download, 1);
  const arq = l.novo([linha('g1', { expira_em: iso(agora + 10 * HORA) })], [{ ...GAL[0], status: 'arquivada' }]);
  assert.equal((await l.rodar(arq)).download, 0);
  const velho = linha('g1', { expira_em: iso(agora + 10 * HORA) }); delete velho.lembrete_download_em; delete velho.lembrete_guarda_em;
  const sem = l.novo([velho], GAL); const n = l.mandados.length;
  r = await l.rodar(sem); assert.equal(r.semColuna, true); assert.equal(l.mandados.length, n, 'sem as colunas do banco, nada é enviado (para não repetir todo dia)');
  assert.equal((await l.rodar(l.novo([linha('g1', { expira_em: iso(agora + 10 * HORA) })], GAL), { configurado: () => false })).desligado, true);
});

(async () => {
  for (const [nome, fn] of casos) { await fn(); console.log('ok  ' + nome); }
  console.log(`\n${casos.length} testes passaram.`);
})().catch((e) => { console.error(e); process.exit(1); });
