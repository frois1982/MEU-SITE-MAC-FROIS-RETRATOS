// Cadastro que atualiza galerias, escolha registrada pelo Mac e destinatários do e-mail.
// Tudo simulado: nenhum banco, arquivo ou e-mail de verdade.
// Uso: node ferramentas/entrega-drive/testar-painel.cjs
const path = require('path'), assert = require('assert'), esbuild = require('esbuild');
const raiz = path.join(__dirname, '../..');

const rodarModulo = (texto) => { const m = { exports: {} }; new Function('module', 'exports', 'require', texto)(m, m.exports, require); return m.exports; };
const compilar = (arq) => rodarModulo(esbuild.buildSync({ entryPoints: [path.join(raiz, arq)], bundle: true, platform: 'node', format: 'cjs', write: false, external: ['sharp'] }).outputFiles[0].text);
const { acharPorCodigos } = compilar('lib/codigos.ts');
const { registrarEscolha } = compilar('servidor/escolha.ts');
const { tituloComNome, atualizarGaleriasDoCliente } = compilar('servidor/propagar.ts');

/** Só o que estes trechos usam do Supabase. "quebrar" faz uma operação falhar: 'selecoes.upsert'. */
const bancoFalso = (tabelas, quebrar = '') => ({
  tabelas,
  from(nome) {
    let acao = 'ler', dados, maximo = Infinity; const filtros = [];
    const rodar = () => {
      if (quebrar === `${nome}.${acao}`) return { data: null, error: { message: 'falhou de propósito' } };
      const t = (tabelas[nome] ||= []), achadas = t.filter((l) => filtros.every((f) => f(l)));
      if (acao === 'upsert') { for (const d of dados) if (!t.some((l) => l.galeria_id === d.galeria_id && l.foto_id === d.foto_id)) t.push({ ...d }); return { error: null }; }
      if (acao === 'update') { achadas.forEach((l) => Object.assign(l, dados)); return { error: null }; }
      if (acao === 'delete') { tabelas[nome] = t.filter((l) => !achadas.includes(l)); return { error: null }; }
      return { data: structuredClone(achadas.slice(0, maximo)), count: achadas.length, error: null };
    };
    const um = async () => { const r = rodar(); return r.error ? r : { data: r.data[0] ?? null, error: null }; };
    const q = {
      select: () => q, order: () => q, limit: (n) => { maximo = n; return q; }, single: um, maybeSingle: um,
      eq: (k, v) => { filtros.push((l) => l[k] === v); return q; }, in: (k, v) => { filtros.push((l) => v.includes(l[k])); return q; },
      upsert: (d) => { acao = 'upsert'; dados = d; return q; }, update: (d) => { acao = 'update'; dados = d; return q; }, delete: () => { acao = 'delete'; return q; },
      then: (ok, nao) => Promise.resolve(rodar()).then(ok, nao),
    };
    return q;
  },
});

const casos = []; const caso = (nome, fn) => casos.push([nome, fn]);

// ——— Códigos ———
const FOTOS = ['DSC_0012.jpg', 'DSC_0120.jpg', 'DSC_1012.jpg', 'Ana Souza-7.jpg', 'IMG_55.JPG', 'IMG_55-2.jpg', 'DSC_0300.jpg', 'OUTRA_0300.jpg'].map((arquivo, i) => ({ id: 'f' + i, arquivo }));

caso('códigos: número com ou sem zeros na frente casa só com a foto exata', () => {
  assert.deepEqual(acharPorCodigos('12, 0120;1012', FOTOS).ids, ['f0', 'f1', 'f2']);
  assert.deepEqual(acharPorCodigos('0012 12 12', FOTOS).ids, ['f0']);
});
caso('códigos: mensagem de WhatsApp, nomes com e sem extensão, nome com espaço', () => {
  const r = acharPorCodigos('Fotos: 12.\nfoto 120 e nº 1012\ndsc_0012\nAna Souza-7.jpg\n- IMG_55.jpg', FOTOS);
  assert.deepEqual([...r.ids].sort(), ['f0', 'f1', 'f2', 'f3', 'f4']); assert.deepEqual(r.naoAchados, []);
});
caso('códigos: o que serve para duas fotos não é marcado, e o que não existe é avisado', () => {
  const r = acharPorCodigos('300, 999', FOTOS);
  assert.deepEqual(r.ids, []); assert.deepEqual(r.naoAchados, ['999']);
  assert.deepEqual(r.duvidas, [{ codigo: '300', arquivos: ['DSC_0300.jpg', 'OUTRA_0300.jpg'] }]);
});

caso('códigos: nomes longos com data, colados na mesma linha, não marcam foto pela data', () => {
  const fotos = ['ENSAIO ADV - 25 12 2026-3618.jpg', 'ENSAIO ADV - 25 12 2026-3620.jpg', 'ENSAIO ADV - 25 12 2026-0025.jpg', 'ENSAIO ADV - 25 12 2026-0012.jpg'].map((arquivo, i) => ({ id: 'n' + i, arquivo }));
  const r = acharPorCodigos('ensaio adv - 25 12 2026-3618.JPG ENSAIO ADV - 25 12 2026-3620', fotos);
  assert.deepEqual([...r.ids].sort(), ['n0', 'n1']); assert.deepEqual(r.naoAchados, []);
  assert.deepEqual(acharPorCodigos('3618, 25', fotos).ids, ['n0', 'n2']);
});

// ——— Escolha registrada pelo Mac ———
const montar = (extra = {}, quebrar) => bancoFalso({
  galerias: [{ id: 'g1', status: 'rascunho', codigo_acesso: null, ...extra }],
  fotos: ['a', 'b', 'c'].map((id) => ({ id, galeria_id: 'g1' })).concat({ id: 'x', galeria_id: 'g2' }),
  selecoes: [{ galeria_id: 'g1', foto_id: 'a' }, { galeria_id: 'g2', foto_id: 'x' }], pedidos: [],
}, quebrar);
const servicos = (banco, pago = false) => ({ banco, descartarCobranca: async () => !pago, novaSenha: () => ({ codigo_acesso: 'NOVA', senha_hash: 'h' }) });
const marcadas = (b, g = 'g1') => b.tabelas.selecoes.filter((s) => s.galeria_id === g).map((s) => s.foto_id).sort();

caso('escolha: troca as marcadas, fecha a seleção, cria a senha e não mexe em outra galeria', async () => {
  const b = montar();
  assert.deepEqual(await registrarEscolha('g1', { fotos: ['b', 'c', 'c'] }, servicos(b)), { ok: true, escolhidas: 2 });
  assert.deepEqual(marcadas(b), ['b', 'c']); assert.deepEqual(marcadas(b, 'g2'), ['x']);
  assert.equal(b.tabelas.galerias[0].status, 'selecao_finalizada'); assert.equal(b.tabelas.galerias[0].codigo_acesso, 'NOVA');
});
caso('escolha: galeria que já tem senha continua com a mesma', async () => {
  const b = montar({ status: 'enviada', codigo_acesso: 'ANTIGA' });
  await registrarEscolha('g1', { fotos: ['b'] }, servicos(b));
  assert.equal(b.tabelas.galerias[0].codigo_acesso, 'ANTIGA'); assert.equal(b.tabelas.galerias[0].senha_hash, undefined);
});
caso('escolha: recusa foto de outra galeria, lista vazia sem confirmação e escolha já fechada', async () => {
  for (const [extra, corpo, status] of [
    [{}, { fotos: ['a', 'x'] }, 400], [{}, { fotos: [] }, 400], [{}, {}, 400],
    [{ status: 'selecao_finalizada' }, { fotos: ['a'] }, 409], [{ status: 'entregue' }, { fotos: ['a'] }, 409], [{ status: 'arquivada' }, { fotos: ['a'] }, 409],
  ]) {
    const b = montar(extra), antes = JSON.stringify(b.tabelas);
    await assert.rejects(registrarEscolha('g1', corpo, servicos(b)), (e) => e.status === status);
    assert.equal(JSON.stringify(b.tabelas), antes);
  }
});
caso('escolha: seguir sem marcar fecha a seleção e mantém o que o cliente já tinha marcado', async () => {
  const b = montar({ status: 'enviada' });
  await registrarEscolha('g1', { fotos: [], sem_marcar: true }, servicos(b));
  assert.deepEqual(marcadas(b), ['a']); assert.equal(b.tabelas.galerias[0].status, 'selecao_finalizada');
});
caso('escolha: pedido em aberto é cancelado; se o cliente acabou de pagar, nada muda', async () => {
  const pedido = { id: 'p1', galeria_id: 'g1', status: 'aguardando_pagamento' };
  const b = montar({ status: 'enviada' }); b.tabelas.pedidos.push({ ...pedido });
  await registrarEscolha('g1', { fotos: ['b'] }, servicos(b));
  assert.equal(b.tabelas.pedidos[0].status, 'cancelado');
  const p = montar({ status: 'enviada' }); p.tabelas.pedidos.push({ ...pedido }); const antes = JSON.stringify(p.tabelas);
  await assert.rejects(registrarEscolha('g1', { fotos: ['b'] }, servicos(p, true)), (e) => e.status === 409);
  assert.equal(JSON.stringify(p.tabelas), antes);
});
caso('escolha: se a gravação falhar, a escolha anterior continua e a galeria não fecha', async () => {
  const b = montar({ status: 'enviada' }, 'selecoes.upsert');
  await assert.rejects(registrarEscolha('g1', { fotos: ['b'] }, servicos(b)), (e) => e.status === 500);
  assert.deepEqual(marcadas(b), ['a']); assert.equal(b.tabelas.galerias[0].status, 'enviada');
});
caso('escolha: com mais de cem fotos para desmarcar, todas saem', async () => {
  const ids = Array.from({ length: 253 }, (_, i) => 'n' + i);
  const b = bancoFalso({ galerias: [{ id: 'g1', status: 'enviada', codigo_acesso: 'S' }], fotos: ids.map((id) => ({ id, galeria_id: 'g1' })), selecoes: ids.map((foto_id) => ({ galeria_id: 'g1', foto_id })), pedidos: [] });
  await registrarEscolha('g1', { fotos: ['n7'] }, servicos(b));
  assert.deepEqual(marcadas(b), ['n7']);
});

// ——— Cadastro → galerias ———
caso('título: troca só o nome inteiro', () => {
  assert.equal(tituloComNome('Retratos Leonardo Sales', 'Leonardo Sales', 'Leonardo Salles'), 'Retratos Leonardo Salles');
  assert.equal(tituloComNome('Banana Ana', 'Ana', 'Bia'), 'Banana Bia');
  assert.equal(tituloComNome('Retratos José', 'Jos', 'Zé'), 'Retratos José');
  assert.equal(tituloComNome('Retratos Ana Paula', 'Ana', 'Ana Paula'), 'Retratos Ana Paula');
  assert.equal(tituloComNome('Ensaio (A.B.) $1', '(A.B.)', '$&'), 'Ensaio $& $1');
  assert.equal(tituloComNome('Projeto Liderança', 'Ana', 'Bia'), 'Projeto Liderança');
});
caso('cadastro: nome e contatos mudam só nas galerias do cliente, sem trocar o link', async () => {
  const b = bancoFalso({ galerias: [
    { id: 'g1', cliente_id: 'c1', cliente_nome: 'Leonardo Sales', titulo: 'Retratos Leonardo Sales', slug: 'leonardo-sales-abc12', cliente_email: 'velho@x.com', status: 'enviada' },
    { id: 'g2', cliente_id: 'c2', cliente_nome: 'Leonardo Sales', titulo: 'Retratos Leonardo Sales', slug: 'outro' },
  ] });
  assert.equal(await atualizarGaleriasDoCliente(b, 'c1', { nome: 'Leonardo Salles', email: null, whatsapp: '48 90000-0000' }), 1);
  assert.deepEqual(b.tabelas.galerias[0], { id: 'g1', cliente_id: 'c1', cliente_nome: 'Leonardo Salles', titulo: 'Retratos Leonardo Salles', slug: 'leonardo-sales-abc12', cliente_email: null, cliente_whatsapp: '48 90000-0000', status: 'enviada' });
  assert.equal(b.tabelas.galerias[1].cliente_nome, 'Leonardo Sales');
});

// ——— Quem recebe o e-mail (a API de verdade, com banco e Brevo de mentira) ———
const BASE_FALSA = `
  export const db = () => globalThis.__banco;
  export const linkLeitura = async (c) => 'https://fotos.invalid/' + c;
  export const linkEnvio = async (c) => c;
  export const apagarArquivos = async () => {};
  export const chaveFoto = (g, t, a) => g + '/' + t + '/' + a;
  export const criarSessao = () => 'x'; export const lerSessao = () => ({ papel: 'estudio' }); export const cookie = () => '';
  export const hashSenha = () => 'h'; export const iguaisSeguro = () => true; export const conferirSenha = () => true;
  export const erro = (res, s, m) => res.status(s).json({ erro: m });`;
const compilarApi = async () => rodarModulo((await esbuild.build({
  entryPoints: [path.join(raiz, 'api/estudio.ts')], bundle: true, platform: 'node', format: 'cjs', write: false, external: ['sharp'],
  plugins: [{ name: 'base-falsa', setup(b) {
    b.onResolve({ filter: /(^\.\/base\.js$)|(servidor\/base\.js$)/ }, () => ({ path: 'base', namespace: 'falsa' }));
    b.onLoad({ filter: /.*/, namespace: 'falsa' }, () => ({ contents: BASE_FALSA, loader: 'js' }));
  } }],
})).outputFiles[0].text).default;

caso('e-mail: cliente, cópia, os dois ou ninguém', async () => {
  const api = await compilarApi(), fetchReal = global.fetch, chaveReal = process.env.BREVO_API_KEY;
  process.env.BREVO_API_KEY = 'chave-de-mentira'; process.env.AVISO_EMAIL = 'estudio@teste.invalid'; process.env.SITE_URL = 'https://site.invalid';
  let enviados = [];
  global.fetch = async (url, o) => { assert.ok(String(url).startsWith('https://api.brevo.com/')); enviados.push(JSON.parse(o.body)); return { ok: true }; };
  try {
    const chamar = async (corpo, email = 'cliente@teste.invalid') => {
      const banco = bancoFalso({ galerias: [{ id: 'g1', slug: 's', status: 'rascunho', cliente_nome: 'ZZ Cliente', cliente_email: email, titulo: 'T', capa_foto_id: null }], fotos: [{ id: 'a', galeria_id: 'g1' }] });
      globalThis.__banco = banco; enviados = [];
      let saida; const res = { setHeader() {}, status() { return res; }, json(j) { saida = j; return res; } };
      await api({ method: 'POST', query: { acao: 'liberar' }, body: { id: 'g1', ...corpo }, cookies: {}, headers: { host: 'x' } }, res);
      return { saida, para: enviados.map((e) => e.to[0].email), assuntos: enviados.map((e) => e.subject), g: banco.tabelas.galerias[0] };
    };
    let r = await chamar({});
    assert.deepEqual(r.para, ['cliente@teste.invalid']); assert.equal(r.saida.copia, 'nao_pedido');
    r = await chamar({ para_cliente: false, para_mim: true });
    assert.deepEqual(r.para, ['estudio@teste.invalid']); assert.equal(r.saida.email, 'nao_pedido'); assert.equal(r.saida.copia, 'enviado');
    assert.ok(r.assuntos[0].startsWith('[Sua cópia · ZZ Cliente] ')); assert.equal(r.g.email_enviado_em, undefined); assert.equal(r.g.status, 'enviada');
    r = await chamar({ para_cliente: true, para_mim: true });
    assert.deepEqual(r.para, ['cliente@teste.invalid', 'estudio@teste.invalid']); assert.ok(r.g.email_enviado_em);
    assert.ok(!r.assuntos[0].includes('Sua cópia'));
    for (const corpo of [{ para_cliente: false, para_mim: false }, { enviar_email: false, para_cliente: true, para_mim: true }]) {
      r = await chamar(corpo); assert.deepEqual(r.para, []); assert.equal(r.g.status, 'enviada'); assert.ok(r.g.codigo_acesso);
    }
    r = await chamar({ para_cliente: true, para_mim: true }, null);
    assert.deepEqual(r.para, ['estudio@teste.invalid']); assert.equal(r.saida.email, 'sem_email');
  } finally { global.fetch = fetchReal; process.env.BREVO_API_KEY = chaveReal ?? ''; }
});

(async () => {
  for (const [nome, fn] of casos) { await fn(); console.log('ok  ' + nome); }
  console.log(`\n${casos.length} testes passaram.`);
})().catch((e) => { console.error(e); process.exit(1); });
