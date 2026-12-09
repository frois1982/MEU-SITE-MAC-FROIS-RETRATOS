// Teste de ponta a ponta da Entrega, sem tocar em nada de verdade: o código do site conversa com o Codigo.gs
// rodando sobre um Drive de mentira; o banco e o armazenamento também são simulados.
// Uso: node ferramentas/entrega-drive/testar-site.cjs
const path = require('path'), assert = require('assert'), esbuild = require('esbuild');
const { mundo } = require('./drive-de-mentira.cjs');

const compilar = (arq) => {
  const saida = esbuild.buildSync({ entryPoints: [path.join(__dirname, '../..', arq)], bundle: true, platform: 'node', format: 'cjs', write: false, external: ['sharp'] }).outputFiles[0].text;
  const modulo = { exports: {} };
  new Function('module', 'exports', 'require', saida)(modulo, modulo.exports, require);
  return modulo.exports;
};
const painel = compilar('servidor/entregas-painel.ts');
const base = compilar('servidor/entregas.ts');
const escolhaDrive = compilar('servidor/escolha-drive.ts');
const marca = compilar('servidor/marca-dagua.ts');
const sharp = require('sharp');

/** Só o que o código usa do Supabase. "semTabela" imita o banco antes do arquivo 005. */
const bancoFalso = ({ semTabela = false } = {}) => {
  const tabelas = { galerias: [], entregas: [], fotos: [], selecoes: [] };
  const from = (nome) => {
    let acao = 'ler', dados, maximo = Infinity; const filtros = [];
    const rodar = () => {
      if (semTabela && nome === 'entregas') return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.entregas' in the schema cache" } };
      const t = tabelas[nome], acha = () => t.filter((l) => filtros.every(([k, v, teste]) => (teste ? teste(l[k], v) : l[k] === v)));
      if (acao === 'upsert' && nome === 'fotos') {
        for (const d of dados) if (!t.some((l) => l.galeria_id === d.galeria_id && l.arquivo === d.arquivo)) t.push({ id: 'foto-' + t.length, ...structuredClone(d) });
        return { error: null };
      }
      if (acao === 'upsert') {
        if (t.some((l) => l.pasta_id === dados.pasta_id && l.galeria_id !== dados.galeria_id)) return { error: { code: '23505', message: 'duplicate' } };
        const i = t.findIndex((l) => l.galeria_id === dados.galeria_id);
        if (i < 0) t.push(structuredClone(dados)); else t[i] = { ...t[i], ...structuredClone(dados) };
        return { error: null };
      }
      if (acao === 'update') { acha().forEach((l) => Object.assign(l, structuredClone(dados))); return { error: null }; }
      return { data: structuredClone(acha().slice(0, maximo)), error: null };
    };
    const um = async () => { const r = rodar(); return r.error ? r : { data: r.data[0] ?? null, error: null }; };
    const q = {
      select: () => q, order: () => q, lte: (k, v) => { filtros.push([k, v, (a, b) => a != null && Date.parse(a) <= Date.parse(b)]); return q; }, eq: (k, v) => { filtros.push([k, v]); return q; },
      neq: (k, v) => { filtros.push([k, v, (a, b) => a !== b]); return q; }, in: (k, v) => { filtros.push([k, v, (a, b) => b.includes(a)]); return q; }, limit: (n) => { maximo = n; return q; }, single: um, maybeSingle: um,
      upsert: (d) => { acao = 'upsert'; dados = d; return q; }, update: (d) => { acao = 'update'; dados = d; return q; },
      then: (ok, nao) => Promise.resolve(rodar()).then(ok, nao),
    };
    return q;
  };
  return { from, tabelas };
};

const bancoSemTabela = () => ({ banco: bancoFalso({ semTabela: true }), apagarArquivos: async () => { throw new Error('não devia apagar'); } });

const SENHA = 'k'.repeat(40);
const ID = (n) => `arquivo-de-teste-${n}`;
const PASTA = 'pasta-de-teste-0001';

function cenario(opcoes) {
  const m = mundo(); m.props.CHAVE = SENHA;
  const pasta = m.novo(PASTA, 'ZZ Ensaio do site', [m.raiz]);
  m.novo(ID('f1'), 'a 1.jpg', [PASTA], { pasta: false }); m.novo(ID('f2'), 'a 2.jpg', [PASTA], { pasta: false });
  m.novo(ID('zip'), 'todas.zip', [PASTA], { pasta: false });
  const banco = bancoFalso(opcoes);
  banco.tabelas.galerias.push({ id: 'g1', status: 'selecao_finalizada' }, { id: 'g2', status: 'enviada' });
  const apagadas = [];
  process.env.ENTREGAS_URL = 'https://script.google.com/macros/s/IMPLANTACAO_DE_TESTE/exec';
  process.env.ENTREGAS_CHAVE = SENHA;
  const enviados = [];
  const buscar = async (url, o) => { enviados.push({ url, corpo: o.body }); return { text: async () => m.ctx.doPost({ postData: { contents: o.body } }) }; };
  const s = {
    banco, linkEnvio: async (c) => `envio:${c}`, linkLeitura: async (c) => `ver:${c}`,
    apagarArquivos: async (c) => { apagadas.push(...c); }, drive: (a, d) => base.pedirDrive(a, d, buscar),
  };
  const fazer = (acao, corpo = {}, g = 'g1') => painel.acaoEntrega(acao, g, corpo, s);
  const previas = (ids) => fazer('entrega_previas', { fotos: ids.map((n) => ({ id: ID(n), largura: 4000, altura: 6000 })) });
  return { m, pasta, banco, s, fazer, previas, apagadas, enviados, buscar };
}

let total = 0;
const caso = async (nome, fn) => { await fn(); total++; console.log('ok  ' + nome); };
const recusa = (p, status, texto) => assert.rejects(p, (e) => e.status === status && texto.test(e.message));
const cliente = (c, agora) => base.entregaDoCliente(c.banco.tabelas.entregas[0], c.s.linkLeitura, agora);

(async () => {
  await caso('caminho completo: escolher pasta, enviar cópias, liberar, cliente vê, encerrar', async () => {
    const c = cenario();
    assert.deepEqual((await c.fazer('entrega_pastas')).pastas.map((p) => p.id), [PASTA]);
    const lida = (await c.fazer('entrega_pasta', { pasta_id: PASTA })).entrega;
    assert.equal(lida.arquivos.length, 3); assert.match(lida.impedimento, /2 fotos/); assert.equal(await cliente(c), null);
    const { links } = await c.fazer('entrega_assinar', { ids: [ID('f1'), ID('f2')] });
    assert.equal(links[0].previa, `envio:g/g1/e/p/${ID('f1')}.jpg`);
    await recusa(c.fazer('entrega_liberar', { dias: 15 }), 409, /cópias/); assert.equal(c.pasta.acesso, 'PRIVATE');
    assert.equal((await c.previas(['f1', 'f2'])).entrega.impedimento, null);
    const no = (await c.fazer('entrega_liberar', { dias: 15 })).entrega;
    assert.equal(no.status, 'liberada'); assert.equal(c.pasta.acesso, 'LINK'); assert.equal(c.banco.tabelas.galerias[0].status, 'entregue');
    const v = await cliente(c);
    assert.equal(v.fotos.length, 2); assert.equal(v.zips.length, 1);
    assert.equal(v.fotos[0].baixar, `https://drive.usercontent.google.com/download?export=download&id=${ID('f1')}`);
    await c.fazer('entrega_encerrar');
    assert.equal(c.pasta.acesso, 'PRIVATE'); assert.deepEqual(await cliente(c), { encerrada: true });
  });

  await caso('vencido o prazo, nenhum código de arquivo sai do servidor, mesmo antes de a rotina rodar', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']); await c.fazer('entrega_liberar', { dias: 5 });
    const ate = Date.parse(c.banco.tabelas.entregas[0].expira_em);
    assert.equal((await cliente(c, ate - 1)).encerrada, false);
    const depois = await cliente(c, ate); assert.deepEqual(depois, { encerrada: true }); assert.ok(!JSON.stringify(depois).includes(ID('f1')));
  });

  await caso('a senha de ligação vai só no corpo, nunca no endereço, e nunca volta para a tela', async () => {
    const c = cenario(); const r = [await c.fazer('entrega_pastas'), await c.fazer('entrega_pasta', { pasta_id: PASTA }), await c.fazer('entrega_ver')];
    assert.ok(c.enviados.every((e) => !e.url.includes(SENHA) && e.corpo.includes(SENHA)));
    assert.ok(!JSON.stringify(r).includes(SENHA));
  });

  await caso('não envia a senha para endereço que não seja o do Apps Script', async () => {
    const c = cenario();
    for (const url of ['http://script.google.com/macros/s/x/exec', 'https://exemplo.test/macros/s/x/exec', 'https://script.google.com.exemplo.test/macros/s/x/exec', '']) {
      process.env.ENTREGAS_URL = url;
      await assert.rejects(base.pedirDrive('pastas', {}, c.buscar), /configurada/);
    }
    assert.equal(c.enviados.length, 0);
  });

  await caso('foto nova na pasta bloqueia a liberação até ter cópia', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']);
    c.m.novo(ID('f3'), 'a 3.jpg', [PASTA], { pasta: false });
    await recusa(c.fazer('entrega_liberar', { dias: 10 }), 409, /1 foto/); assert.equal(c.pasta.acesso, 'PRIVATE');
  });

  await caso('foto retirada da pasta: reler apaga só as cópias dela', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']);
    c.m.itens.delete(ID('f2'));
    const e = (await c.fazer('entrega_pasta', { pasta_id: PASTA })).entrega;
    assert.equal(e.impedimento, null); assert.deepEqual(c.apagadas, [`g/g1/e/p/${ID('f2')}.jpg`, `g/g1/e/m/${ID('f2')}.jpg`]);
  });

  await caso('recusas: nomes repetidos, id de fora, prazo longo, pasta de outro cliente, mexer com a entrega no ar', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA });
    await recusa(c.fazer('entrega_assinar', { ids: [ID('zip')] }), 400, /inválida/);
    await recusa(c.fazer('entrega_previas', { fotos: [{ id: 'outro-arquivo-qualquer' }] }), 400, /inválida/);
    await recusa(c.fazer('entrega_pasta', { pasta_id: PASTA }, 'g2'), 409, /outra galeria/);
    await c.previas(['f1', 'f2']);
    await recusa(c.fazer('entrega_liberar', { dias: 30 }), 400, /1 a 15/);
    c.banco.tabelas.galerias[0].status = 'arquivada';
    await recusa(c.fazer('entrega_liberar', { dias: 15 }), 409, /não consegue abrir/);
    c.banco.tabelas.galerias[0].status = 'enviada';
    await c.fazer('entrega_liberar', { dias: 15 });
    await recusa(c.fazer('entrega_pasta', { pasta_id: PASTA }), 409, /Encerre/);
    c.m.novo('s1', 'Sala', [PASTA]); c.m.novo(ID('rep'), 'A 1.JPG', ['s1'], { pasta: false });
    await c.fazer('entrega_encerrar');
    assert.match((await c.fazer('entrega_pasta', { pasta_id: PASTA })).entrega.impedimento, /mesmo nome/);
  });

  await caso('antes de apagar a galeria, fecha a pasta; se o Drive falhar, não deixa apagar', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']); await c.fazer('entrega_liberar', { dias: 15 });
    await recusa(painel.aoApagarGaleria('g1', { ...c.s, drive: async () => { throw new Error('fora do ar'); } }), 502, /fora do ar/);
    assert.equal(c.pasta.acesso, 'LINK');
    assert.equal((await painel.aoApagarGaleria('g1', c.s)).length, 4); assert.equal(c.pasta.acesso, 'PRIVATE'); assert.deepEqual(c.m.apagados, []);
  });

  await caso('pasta do Drive já na lixeira: não impede apagar a galeria', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']); await c.fazer('entrega_liberar', { dias: 15 });
    const r = await painel.aoApagarGaleria('g1', { ...c.s, drive: async () => { throw new Error('A pasta está na lixeira: Mac Frois Testes'); } });
    assert.equal(r.length, 4);
  });

  await caso('antes de criar a tabela no banco: o painel avisa e apagar galeria continua funcionando', async () => {
    const c = cenario({ semTabela: true });
    assert.equal((await c.fazer('entrega_ver')).faltaBanco, true);
    await recusa(c.fazer('entrega_pasta', { pasta_id: PASTA }), 409, /005_entregas/);
    assert.deepEqual(await painel.aoApagarGaleria('g1', c.s), []);
    assert.equal(await base.entregaDoCliente(null, c.s.linkLeitura), null);
  });

  await caso('limpeza: nada antes dos 90 dias; depois apaga só as cópias da entrega, uma única vez', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']); await c.fazer('entrega_liberar', { dias: 15 });
    const fim = Date.parse(c.banco.tabelas.entregas[0].apagar_em);
    assert.deepEqual(await painel.limparVencidas(c.s, fim - 1), { limpas: 0, falhas: 0 }); assert.deepEqual(c.apagadas, []);
    assert.deepEqual(await painel.limparVencidas(c.s, fim), { limpas: 1, falhas: 0 });
    assert.equal(c.apagadas.length, 4); assert.ok(c.apagadas.every((k) => k.startsWith('g/g1/e/')));
    const linha = c.banco.tabelas.entregas[0];
    assert.equal(linha.status, 'encerrada'); assert.ok(linha.arquivos.every((a) => !a.previa));
    assert.deepEqual(await cliente(c, fim), { encerrada: true });
    assert.deepEqual(await painel.limparVencidas(c.s, fim + 1), { limpas: 0, falhas: 0 }); assert.equal(c.apagadas.length, 4);
  });

  await caso('limpeza: entrega nunca liberada fica de fora, e uma falha é tentada de novo sem travar as outras', async () => {
    const c = cenario(); const velho = '2020-01-01T00:00:00.000Z';
    const linha = (g, apagar_em) => ({ galeria_id: g, pasta_id: 'p-' + g, status: 'encerrada', apagar_em, arquivos: [{ id: ID(g), nome: g + '.jpg', tipo: 'foto', previa: true }] });
    c.banco.tabelas.entregas.push(linha('nunca', null), linha('falha', velho), linha('boa', velho));
    const feitas = [];
    const s = { ...c.s, apagarArquivos: async (k) => { if (k[0].startsWith('g/falha/')) throw new Error('armazenamento fora'); feitas.push(...k); } };
    assert.deepEqual(await painel.limparVencidas(s), { limpas: 1, falhas: 1 });
    assert.ok(feitas.every((k) => k.startsWith('g/boa/')));
    assert.deepEqual(c.banco.tabelas.entregas.map((l) => !!l.arquivos[0].previa), [true, true, false]);
    assert.deepEqual(await painel.limparVencidas(c.s), { limpas: 1, falhas: 0 });
    assert.deepEqual(await painel.limparVencidas(bancoSemTabela()), { limpas: 0, falhas: 0 });
  });

  const selecao = (c, g, quantas) => {
    for (let i = 0; i < quantas; i++) c.banco.tabelas.fotos.push({ id: g + '-' + i, galeria_id: g, arquivo: 'IMG_' + i + '.jpg', chave_r2: 'g/' + g + '/p/IMG_' + i + '.jpg' });
  };
  const guardadas = (c, g) => c.banco.tabelas.fotos.filter((f) => f.galeria_id === g && f.chave_r2 !== '').length;
  const liberada = async () => { const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']); await c.fazer('entrega_liberar', { dias: 15 }); return c; };

  await caso('prévias da seleção: ficam até o último instante dos 90 dias e saem depois, em lotes, só dessa galeria', async () => {
    const c = await liberada(); selecao(c, 'g1', 450); selecao(c, 'g2', 3);
    const fim = Date.parse(c.banco.tabelas.entregas[0].apagar_em);
    assert.deepEqual(await painel.limparVencidas(c.s, fim - 1), { limpas: 0, falhas: 0 }); assert.deepEqual(c.apagadas, []);
    assert.deepEqual(await painel.limparVencidas(c.s, fim), { limpas: 1, falhas: 0 });
    assert.equal(c.apagadas.length, 4 + 900); assert.equal(new Set(c.apagadas).size, 904);
    assert.ok(c.apagadas.includes('g/g1/p/IMG_449.jpg') && c.apagadas.includes('g/g1/m/IMG_449.jpg'));
    assert.ok(c.apagadas.every((k) => k.startsWith('g/g1/')));
    assert.equal(guardadas(c, 'g1'), 0); assert.equal(guardadas(c, 'g2'), 3);
    // Os nomes continuam no banco: é o registro da escolha do cliente.
    assert.equal(c.banco.tabelas.fotos.filter((f) => f.galeria_id === 'g1' && f.arquivo).length, 450);
    assert.deepEqual(await painel.limparVencidas(c.s, fim + 1), { limpas: 0, falhas: 0 }); assert.equal(c.apagadas.length, 904);
  });

  await caso('prévias da seleção: se o armazenamento falhar no meio, nada é dado como apagado sem ter saído', async () => {
    const c = await liberada(); selecao(c, 'g1', 450);
    const fim = Date.parse(c.banco.tabelas.entregas[0].apagar_em);
    let vez = 0;
    const s = { ...c.s, apagarArquivos: async (k) => { if (++vez === 3) throw new Error('armazenamento fora'); c.apagadas.push(...k); } };
    assert.deepEqual(await painel.limparVencidas(s, fim), { limpas: 0, falhas: 1 });
    assert.equal(guardadas(c, 'g1'), 250); // só o primeiro lote de 200 saiu e foi marcado
    assert.ok(c.banco.tabelas.entregas[0].arquivos.some((a) => a.previa));
    assert.deepEqual(await painel.limparVencidas(c.s, fim + 1), { limpas: 1, falhas: 0 }); assert.equal(guardadas(c, 'g1'), 0);
  });

  await caso('prévias da seleção: saem mesmo que a entrega já não tenha cópias (arquivos trocados na pasta)', async () => {
    const c = await liberada(); selecao(c, 'g1', 2);
    c.banco.tabelas.entregas[0].arquivos.forEach((a) => { delete a.previa; });
    assert.deepEqual(await painel.limparVencidas(c.s, Date.parse(c.banco.tabelas.entregas[0].apagar_em)), { limpas: 1, falhas: 0 });
    assert.equal(c.apagadas.length, 4); assert.equal(guardadas(c, 'g1'), 0);
  });

  await caso('prévias da seleção: galeria sem entrega liberada pelo site não é tocada', async () => {
    const c = cenario(); selecao(c, 'g1', 5); selecao(c, 'g2', 5);
    await c.fazer('entrega_pasta', { pasta_id: PASTA });
    assert.deepEqual(await painel.limparVencidas(c.s, Date.now() + 400 * 24 * 3600e3), { limpas: 0, falhas: 0 });
    assert.deepEqual(c.apagadas, []); assert.equal(guardadas(c, 'g1') + guardadas(c, 'g2'), 10);
  });

  await caso('aba Entregas: cada situação cai no grupo certo, nos limites dos prazos', async () => {
    const T = Date.parse('2027-01-10T12:00:00Z'), em = (ms) => new Date(T + ms).toISOString();
    const l = (status, expira, apagar) => ({ status, expira_em: expira === null ? null : em(expira), apagar_em: apagar === null ? null : em(apagar) });
    const s = painel.situacaoEntrega;
    assert.equal(s('rascunho', undefined, T), null); assert.equal(s('enviada', undefined, T), null); assert.equal(s('arquivada', undefined, T), null);
    assert.equal(s('selecao_finalizada', undefined, T), 'falta'); assert.equal(s('selecao_finalizada', l('preparando', null, null), T), 'falta');
    assert.equal(s('entregue', undefined, T), 'encerrada');
    assert.equal(s('entregue', l('liberada', 1, 90000), T), 'aberta'); assert.equal(s('entregue', l('liberada', 0, 90000), T), 'encerrada');
    assert.equal(s('entregue', l('encerrada', null, 90000), T), 'encerrada');
    assert.equal(s('entregue', l('encerrada', -9000, 0), T), 'fim'); assert.equal(s('entregue', l('encerrada', -9000, 1), T), 'encerrada');
  });

  await caso('aba Entregas: a lista traz só o que está na fase de entrega, sem códigos de arquivo, e não altera nada', async () => {
    const tabelas = {
      galerias: [{ id: 'a', cliente_nome: 'A', status: 'enviada' }, { id: 'b', cliente_nome: 'B', status: 'entregue' }],
      entregas: [{ galeria_id: 'b', pasta_nome: 'Pasta B', status: 'preparando', arquivos: [{ id: 'segredo', tipo: 'foto' }, { id: 'z', tipo: 'zip' }], liberada_em: null, expira_em: null, apagar_em: null }],
    };
    // Só select e order: qualquer tentativa de gravar quebraria o teste.
    const banco = { from: (n) => { const q = { select: () => q, order: () => q, then: (ok) => ok({ data: tabelas[n], error: null }) }; return q; } };
    const r = await painel.listarEntregas(banco, Date.now());
    assert.deepEqual(r.map((x) => [x.id, x.situacao, x.pasta, x.fotos]), [['b', 'falta', 'Pasta B', 1]]);
    assert.ok(!JSON.stringify(r).includes('segredo'));
  });

  const jpeg = (largura, altura) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, altura >> 8, altura & 255, largura >> 8, largura & 255, 1, 1, 17, 0, 0xff, 0xd9]).toString('base64');
  await caso('buscar no Drive: as cópias vêm do próprio Drive, aos poucos, e o ZIP entra na entrega quando fica pronto', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA });
    const gravadas = [], pedidos = []; let passosDoZip = 0, ruim = false;
    const real = c.s.drive;
    c.s.gravarCopia = async (chave) => { gravadas.push(chave); };
    c.s.drive = async (acao, d) => {
      if (acao === 'miniaturas') { pedidos.push(d.ids.length); return d.ids.map((id) => ({ id, grande: ruim ? 'eA==' : jpeg(2048, 1365), mini: jpeg(640, 427) })); }
      if (acao === 'zip') return { pronto: ++passosDoZip > 1, enviado: passosDoZip * 50, total: 100 };
      return real(acao, d);
    };
    ruim = true;
    const mal = await c.fazer('entrega_copias'); assert.equal(gravadas.length, 0); ruim = false;
    assert.deepEqual(mal.falhas.map((x) => x.motivo), Array(2).fill('O Drive não devolveu uma imagem válida.')); assert.equal(mal.faltam, 0, 'as que falharam não são pedidas de novo na mesma rodada');
    const r = await c.fazer('entrega_copias');
    assert.equal(r.faltam, 0); assert.equal(gravadas.length, 4); assert.ok(gravadas.every((k) => k.startsWith('g/g1/e/')));
    const foto = c.banco.tabelas.entregas[0].arquivos.find((a) => a.tipo === 'foto');
    assert.deepEqual([foto.previa, foto.largura, foto.altura], [true, 2048, 1365]);
    await c.fazer('entrega_copias'); assert.equal(pedidos.length, 2, 'sem foto faltando, não pede de novo');
    c.m.novo(ID('zipnovo'), 'Maria - fotos em alta.zip', [PASTA], { pasta: false });
    const um = await c.fazer('entrega_zip'); assert.equal(um.zip.pronto, false); assert.equal(um.entrega, undefined);
    const dois = await c.fazer('entrega_zip'); assert.equal(dois.zip.pronto, true);
    assert.ok(dois.entrega.arquivos.some((a) => a.nome === 'Maria - fotos em alta.zip')); assert.equal(dois.entrega.impedimento, null);
    await c.fazer('entrega_liberar', { dias: 5 });
    for (const acao of ['entrega_copias', 'entrega_zip']) await recusa(c.fazer(acao), 409, /Encerre/);
  });

  await caso('cópia que o Drive devolve em WebP é guardada como JPG', async () => {
    const sharp = require('sharp');
    const webp = (await sharp({ create: { width: 1440, height: 1440, channels: 3, background: '#777' } }).webp().toBuffer()).toString('base64');
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA });
    const gravadas = [], real = c.s.drive;
    c.s.gravarCopia = async (chave, dados) => { gravadas.push(dados); };
    c.s.drive = async (acao, d) => (acao === 'miniaturas' ? d.ids.map((id) => ({ id, grande: webp, mini: webp })) : real(acao, d));
    const r = await c.fazer('entrega_copias');
    assert.deepEqual([r.faltam, r.falhas.length, gravadas.length], [0, 0, 4]);
    assert.ok(gravadas.every((b) => b[0] === 0xff && b[1] === 0xd8));
    assert.equal(r.entrega.impedimento, null);
  });

  await caso('uma foto sem cópia não trava as outras, e dá para liberar assim mesmo', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA });
    const real = c.s.drive;
    c.s.gravarCopia = async () => {};
    c.s.drive = async (acao, d) => (acao === 'miniaturas' ? d.ids.map((id) => ({ id, grande: id === ID('f2') ? 'eA==' : jpeg(2048, 1365), mini: jpeg(640, 427) })) : real(acao, d));
    const r = await c.fazer('entrega_copias');
    assert.equal(r.falhas.length, 1); assert.equal(r.entrega.soPrevias, true); assert.match(r.entrega.impedimento, /1 foto/);
    await recusa(c.fazer('entrega_liberar', { dias: 5 }), 409, /cópia de exibição/);
    await c.fazer('entrega_liberar', { dias: 5, mesmo_assim: true });
    const visto = await cliente(c);
    assert.equal(visto.fotos.length, 2, 'o cliente recebe todas');
    const sem = visto.fotos.find((x) => x.id === ID('f2'));
    assert.ok(sem.mini.startsWith('data:image/svg+xml') && sem.baixar.includes(ID('f2')));
  });

  await caso('reler a mesma pasta não zera os 90 dias; vencida a guarda, não dá para reabrir', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']); await c.fazer('entrega_liberar', { dias: 5 });
    const antes = c.banco.tabelas.entregas[0].apagar_em;
    await c.fazer('entrega_encerrar'); await c.fazer('entrega_pasta', { pasta_id: PASTA });
    assert.equal(c.banco.tabelas.entregas[0].apagar_em, antes);
    c.banco.tabelas.entregas[0].apagar_em = '2020-01-01T00:00:00.000Z';
    for (const [acao, corpo] of [['entrega_pasta', { pasta_id: PASTA }], ['entrega_assinar', { ids: [ID('f1')] }], ['entrega_previas', { fotos: [{ id: ID('f1') }] }], ['entrega_liberar', { dias: 5 }]]) {
      await recusa(c.fazer(acao, corpo), 409, /guarda/);
    }
    assert.equal((await c.fazer('entrega_ver')).entrega.guardaVencida, true);
  });

  /** Um cliente novo com ensaio na "Escolha", ligado ao programa do Drive de verdade (sobre o Drive de mentira). */
  const ensaio = (nomes, cliente = 'Maria Silva') => {
    const c = cenario();
    const r = c.m.ctx.criarPasta(cliente);
    const por = (nome) => [...c.m.itens.values()].find((x) => x.pasta && x.nome === nome && x.pais.some((p) => c.m.itens.get(p)?.nome === cliente));
    const escolha = por('Escolha');
    nomes.forEach((n, i) => c.m.novo(ID('e' + i), n, [escolha.id], { pasta: false }));
    // Os códigos das pastas novas precisam parecer com os do Drive.
    const idEntrega = 'pasta-entrega-do-cliente-01';
    const entrega = c.m.itens.get(r.id);
    c.m.itens.delete(r.id); c.m.novo(idEntrega, entrega.nome, entrega.pais);
    c.banco.tabelas.galerias.push({ id: 'g3', status: 'rascunho', cliente_nome: cliente, capa_foto_id: null });
    const pedidos = [], gravadas = [];
    Object.assign(c.m.ctx.Utilities, { base64Encode: (x) => Buffer.from(x).toString('base64') });
    c.m.ctx.ScriptApp.getOAuthToken = () => 'ficha';
    c.m.ctx.UrlFetchApp = { fetch: (url) => { pedidos.push(url); const l = url.endsWith('=s640') ? 640 : 1600; return { getResponseCode: () => 200, getContent: () => [...Buffer.from(jpeg(l, Math.round(l * 2 / 3)), 'base64')] }; } };
    c.m.ctx.UrlFetchApp.fetchAll = (l) => l.map((p) => c.m.ctx.UrlFetchApp.fetch(p.url, p));
    c.s.gravarCopia = async (chave) => { gravadas.push(chave); };
    c.s.marcar = async (jpg) => jpg; // os "JPG" do Drive de mentira são só cabeçalhos; a marca de verdade é testada à parte
    const rodar = (acao, corpo = {}) => escolhaDrive.acaoDrive(acao, 'g3', corpo, c.s);
    const daGaleria = () => c.banco.tabelas.fotos.filter((f) => f.galeria_id === 'g3').sort((x, y) => x.ordem - y.ordem);
    const importarTudo = async () => { let r; for (let i = 0; i < 20; i++) { r = await rodar('drive_importar'); if (!r.faltam) return r; } throw new Error('não terminou'); };
    const noTratamento = () => [...c.m.itens.values()].filter((x) => !x.pasta && x.pais.includes(por('Tratamento').id)).map((x) => x.nome).sort();
    return { ...c, idEntrega, escolha, por, pedidos, gravadas, rodar, daGaleria, importarTudo, noTratamento, galeria: c.banco.tabelas.galerias.at(-1) };
  };
  const NOMES = [1, 2, 3, 4, 5, 6, 10].map((n) => 'ENSAIO 25 12 2026-' + n + '.jpg');

  await caso('puxar da Escolha: a galeria nasce em ordem, aos poucos, com cópias leves e a pasta achada pelo nome', async () => {
    const c = ensaio(NOMES);
    const um = await c.rodar('drive_importar');
    assert.deepEqual([um.importadas, um.faltam, um.naEscolha, um.pasta_id], [6, 1, 7, c.idEntrega]);
    assert.equal(c.galeria.capa_foto_id, c.daGaleria()[0].id);
    await c.importarTudo();
    assert.deepEqual(c.daGaleria().map((f) => f.arquivo), NOMES);
    assert.deepEqual(c.daGaleria().map((f) => f.ordem), [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual([c.daGaleria()[0].largura, c.daGaleria()[0].chave_r2], [1600, 'g/g3/p/' + NOMES[0]]);
    assert.equal(c.gravadas.length, 14); assert.ok(!c.pedidos.some((u) => !/=s(1600|640)$/.test(u)));
    const antes = c.pedidos.length;
    const outra = await c.rodar('drive_importar');
    assert.deepEqual([outra.importadas, outra.faltam], [0, 0]); assert.equal(c.pedidos.length, antes);
    assert.ok([...c.m.itens.values()].every((x) => x.acesso === 'PRIVATE'));
  });

  await caso('refazer prévias: troca só a prévia grande de cada foto, em lotes, sem mexer em escolhas, capa e ordem', async () => {
    const c = ensaio(NOMES);
    await c.importarTudo();
    c.banco.tabelas.selecoes = [{ galeria_id: 'g3', foto_id: c.daGaleria()[2].id }];
    const antes = c.daGaleria().map((f) => [f.id, f.arquivo, f.ordem, f.chave_r2]);
    const capa = c.galeria.capa_foto_id; c.gravadas.length = 0;
    const a = await c.rodar('drive_refazer', { desde: 0 });
    assert.deepEqual([a.refeitas, a.proximo, a.total, a.naoAchadas.length], [6, 6, 7, 0]);
    const b = await c.rodar('drive_refazer', { desde: a.proximo });
    assert.deepEqual([b.refeitas, b.proximo], [1, null]);
    assert.equal(c.gravadas.length, 7); assert.ok(c.gravadas.every((k) => k.includes('/p/')), 'só a prévia grande é regravada');
    assert.deepEqual(c.daGaleria().map((f) => [f.id, f.arquivo, f.ordem, f.chave_r2]), antes);
    assert.equal(c.galeria.capa_foto_id, capa); assert.equal(c.banco.tabelas.selecoes.length, 1);
  });

  await caso('refazer prévias: foto que sumiu da Escolha fica como está e é avisada; guarda vencida e arquivada recusam', async () => {
    const c = ensaio(NOMES.slice(0, 3));
    await c.importarTudo(); c.gravadas.length = 0;
    const sumida = [...c.m.itens.values()].find((x) => x.nome === NOMES[1]); c.m.itens.delete(sumida.id);
    const r = await c.rodar('drive_refazer', {});
    assert.deepEqual([r.refeitas, r.naoAchadas], [2, [NOMES[1]]]); assert.equal(c.gravadas.length, 2);
    c.galeria.status = 'arquivada'; await recusa(c.rodar('drive_refazer', {}), 409, /arquivada/);
    c.galeria.status = 'enviada'; c.daGaleria()[0].chave_r2 = '';
    await recusa(c.rodar('drive_refazer', {}), 409, /guarda/);
  });

  await caso('puxar da Escolha: foto que já está na galeria não repete; foto nova entra no fim', async () => {
    const c = ensaio(NOMES.slice(0, 3));
    c.banco.tabelas.fotos.push({ id: 'manual', galeria_id: 'g3', arquivo: NOMES[1].toUpperCase(), chave_r2: 'x', ordem: 0 });
    await c.importarTudo(); assert.equal(c.daGaleria().length, 3);
    c.m.novo(ID('tarde'), 'tarde.jpg', [c.escolha.id], { pasta: false });
    assert.equal((await c.rodar('drive_importar')).importadas, 1);
    assert.equal(c.daGaleria().at(-1).arquivo, 'tarde.jpg');
  });

  await caso('puxar da Escolha: imagem inválida não entra; escolha fechada ou prévias já apagadas recusam', async () => {
    const c = ensaio(NOMES.slice(0, 2)); const bom = c.m.ctx.UrlFetchApp.fetch;
    c.m.ctx.UrlFetchApp.fetch = () => ({ getResponseCode: () => 200, getContent: () => [1, 2] });
    await recusa(c.rodar('drive_importar'), 502, /imagem válida/); assert.equal(c.daGaleria().length, 0);
    c.m.ctx.UrlFetchApp.fetch = bom;
    for (const status of ['selecao_finalizada', 'entregue', 'arquivada']) { c.galeria.status = status; await recusa(c.rodar('drive_importar'), 409, /fechada/); }
    c.galeria.status = 'enviada';
    c.banco.tabelas.fotos.push({ id: 'velha', galeria_id: 'g3', arquivo: 'v.jpg', chave_r2: '', ordem: 0 });
    await recusa(c.rodar('drive_importar'), 409, /guarda/); assert.equal(c.gravadas.length, 0);
  });

  await caso('pasta com outro nome, ou cliente que voltou com "(2)": o sistema pergunta em vez de adivinhar', async () => {
    const c = ensaio(NOMES.slice(0, 1)); c.galeria.cliente_nome = 'Maria Silv';
    const r = await c.rodar('drive_importar');
    assert.ok(r.escolher.some((p) => p.id === c.idEntrega)); assert.equal(c.gravadas.length, 0);
    assert.equal((await c.rodar('drive_importar', { pasta_id: c.idEntrega })).importadas, 1);
    const p = (n, id = n) => ({ id, nome: n });
    assert.equal(escolhaDrive.pastaDaGaleria('  maria  SILVA ', [p('Mária Silva'), p('Joana')]).id, 'Mária Silva');
    assert.equal(escolhaDrive.pastaDaGaleria('Maria', [p('Maria'), p('Maria (2)')]), null);
    assert.equal(escolhaDrive.pastaDaGaleria('Maria', [p('Mariana')]), null);
  });

  await caso('separar: só as marcadas desta galeria vão para o Tratamento; repetir não duplica; sem marcadas, avisa', async () => {
    const c = ensaio(NOMES); await c.importarTudo(); c.galeria.status = 'selecao_finalizada';
    await recusa(c.rodar('drive_separar'), 409, /marcadas/);
    const fotos = c.daGaleria();
    c.banco.tabelas.selecoes.push({ galeria_id: 'g3', foto_id: fotos[1].id }, { galeria_id: 'g3', foto_id: fotos[6].id }, { galeria_id: 'g2', foto_id: fotos[0].id });
    const r = await c.rodar('drive_separar');
    assert.deepEqual([r.escolhidas, r.separacao.copiadas, r.separacao.naoAchadas], [2, 2, []]);
    assert.deepEqual(c.noTratamento(), [NOMES[6], NOMES[1]].sort());
    assert.deepEqual((await c.rodar('drive_separar')).separacao.copiadas, 0);
    assert.equal(c.noTratamento().length, 2);
  });

  await caso('guardar cópia: falha passageira é tentada de novo; recusa de verdade e falha que não passa avisam', async () => {
    const com = (respostas) => {
      let vezes = 0;
      const buscar = async () => { const r = respostas[Math.min(vezes++, respostas.length - 1)]; if (r === 'rede') throw new Error('sem rede'); return { ok: r === 200, status: r }; };
      return { gravar: painel.gravadorDeCopias({ linkEnvio: async () => 'envio' }, buscar, 0), vezes: () => vezes };
    };
    const passa = com([500, 'rede', 200]); await passa.gravar('k', new Uint8Array(1)); assert.equal(passa.vezes(), 3);
    const recusada = com([403]); await recusa(recusada.gravar('k', new Uint8Array(1)), 502, /403/); assert.equal(recusada.vezes(), 1);
    const nunca = com([503]); await recusa(nunca.gravar('k', new Uint8Array(1)), 502, /503/); assert.equal(nunca.vezes(), 4);
  });

  await caso('aba Entregas: conta o "Tratamento", move para a "Entrega" e prepara; a galeria fica ligada à entrega', async () => {
    const c = ensaio(NOMES.slice(0, 3)); await c.importarTudo(); c.galeria.status = 'selecao_finalizada';
    c.banco.tabelas.selecoes.push(...c.daGaleria().slice(0, 2).map((f) => ({ galeria_id: 'g3', foto_id: f.id })));
    await c.rodar('drive_separar');
    const visto = await c.rodar('drive_tratamento');
    assert.deepEqual([visto.pasta_id, visto.tratamento.fotos, visto.tratamento.naEntrega], [c.idEntrega, 2, 0]);
    assert.equal(c.noTratamento().length, 2, 'contar não move');
    const r = await c.rodar('drive_mover', { pasta_id: visto.pasta_id });
    assert.deepEqual([r.mudanca.movidas, r.mudanca.restam], [2, 0]); assert.deepEqual(c.noTratamento(), []);
    const lida = (await painel.acaoEntrega('entrega_pasta', 'g3', { pasta_id: c.idEntrega }, c.s)).entrega;
    assert.deepEqual(lida.arquivos.map((a) => a.nome), NOMES.slice(0, 2));
    assert.ok([...c.m.itens.values()].every((x) => x.acesso === 'PRIVATE'));
  });

  await caso('mover com a entrega no ar é recusado pelo site antes de chegar ao Drive', async () => {
    const c = ensaio(NOMES.slice(0, 1)); c.galeria.status = 'selecao_finalizada';
    c.banco.tabelas.entregas.push({ galeria_id: 'g3', pasta_id: c.idEntrega, status: 'liberada', arquivos: [] });
    let pediu = 0; const real = c.s.drive; c.s.drive = (a, d) => { pediu++; return real(a, d); };
    for (const acao of ['drive_tratamento', 'drive_mover']) await recusa(c.rodar(acao), 409, /no ar/);
    assert.equal(pediu, 0);
  });

  await caso('e-mail da entrega: só com o download aberto, para quem for marcado, com o link e o prazo', async () => {
    const c = cenario(); const g = c.banco.tabelas.galerias[0];
    Object.assign(g, { cliente_nome: 'Maria Teste', cliente_email: 'maria@exemplo.test', titulo: 'Retratos', slug: 'maria-x', codigo_acesso: 'ABC234' });
    const mandados = []; let falha = false, ligado = true;
    c.s.origem = 'https://site.invalid';
    c.s.email = { configurado: () => ligado, estudio: () => 'estudio@exemplo.test', enviar: async (d) => { if (falha) throw new Error('fora do ar'); mandados.push(d); } };
    const pedir = (corpo = { para_cliente: true }) => c.fazer('entrega_email', corpo);
    await recusa(pedir(), 409, /Libere/);
    await c.fazer('entrega_pasta', { pasta_id: PASTA }); await recusa(pedir(), 409, /Libere/);
    await c.previas(['f1', 'f2']); await c.fazer('entrega_liberar', { dias: 5 });
    await recusa(pedir({}), 400, /quem recebe/);
    assert.deepEqual(await pedir(), { email: 'enviado', copia: 'nao_pedido' });
    assert.deepEqual([mandados[0].para, mandados[0].copia, mandados[0].link, mandados[0].codigo], ['maria@exemplo.test', false, 'https://site.invalid/galeria/maria-x?acesso=ABC234', 'ABC234']);
    assert.equal(mandados[0].ate, c.banco.tabelas.entregas[0].expira_em);
    assert.deepEqual(await pedir({ para_mim: true }), { email: 'nao_pedido', copia: 'enviado' }); assert.equal(mandados[1].para, 'estudio@exemplo.test');
    g.cliente_email = null; assert.equal((await pedir()).email, 'sem_email'); g.cliente_email = 'maria@exemplo.test';
    falha = true; assert.match((await pedir()).email, /falhou: fora do ar/); falha = false;
    ligado = false; await recusa(pedir(), 503, /não está configurado/); ligado = true;
    c.banco.tabelas.entregas[0].expira_em = '2020-01-01T00:00:00.000Z'; await recusa(pedir(), 409, /Libere/);
    await c.fazer('entrega_encerrar'); await recusa(pedir(), 409, /Libere/);
    assert.equal(mandados.length, 2);
  });

  await caso('marca d\'água: a prévia da seleção sai com no máximo 1100 px, sem marca e no mesmo formato', async () => {
    const original = await sharp({ create: { width: 1600, height: 1067, channels: 3, background: { r: 120, g: 140, b: 110 } } }).jpeg().toBuffer();
    const marcada = await marca.marcarSelecao(original);
    const lida = await sharp(marcada).metadata();
    assert.equal(lida.format, 'jpeg'); assert.equal(Math.max(lida.width, lida.height), marca.LADO_DA_SELECAO);
    assert.ok(Math.abs(lida.width / lida.height - 1600 / 1067) < 0.01, 'mantém a proporção');
    const semMarca = await sharp(original).resize({ width: 1100 }).jpeg({ quality: 80 }).toBuffer();
    const a = await sharp(marcada).raw().toBuffer(), b = await sharp(semMarca).raw().toBuffer();
    let diferentes = 0; for (let i = 0; i < a.length; i += 97) if (Math.abs(a[i] - b[i]) > 12) diferentes++;
    assert.ok(diferentes / (a.length / 97) < 0.01, 'sem marca: a foto sai só reduzida: ' + diferentes);
    const pequena = await sharp({ create: { width: 500, height: 400, channels: 3, background: '#888' } }).jpeg().toBuffer();
    assert.equal((await sharp(await marca.marcarSelecao(pequena)).metadata()).width, 500, 'foto pequena não é ampliada');
  });

  await caso('importar da Escolha: grava a prévia marcada e deixa a miniatura como está', async () => {
    const c = ensaio(NOMES.slice(0, 2)); const vistos = [];
    c.s.marcar = async (jpg) => { vistos.push(jpg.length); return jpg; };
    await c.importarTudo();
    assert.equal(vistos.length, 2, 'cada prévia passa pela marca');
    assert.equal(c.gravadas.filter((k) => k.includes('/p/')).length, 2); assert.equal(c.gravadas.filter((k) => k.includes('/m/')).length, 2);
    // Se a marca falhar, a foto NÃO entra na galeria (nunca fica uma prévia sem marca).
    const d = ensaio(NOMES.slice(0, 1), 'Joana Souza'); d.s.marcar = async () => { throw new Error('sem memória'); };
    await recusa(d.rodar('drive_importar'), 502, /marca d'água/); assert.equal(d.daGaleria().length, 0);
  });

  await caso('downloads do cliente: só com o download no ar, só códigos da própria entrega, sem repetir', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']);
    const linha = c.banco.tabelas.entregas[0];
    linha.baixadas = [];   // banco com as colunas de 006_downloads.sql
    assert.deepEqual(await base.registrarDownload(c.banco, 'g1', [ID('f1')]), { registrado: 0 }, 'antes de liberar, nada é anotado');
    await c.fazer('entrega_liberar', { dias: 5 });
    assert.deepEqual(await base.registrarDownload(c.banco, 'g1', [ID('f1'), 'codigo-de-outra-entrega-123', 5, null]), { registrado: 1 });
    assert.ok(linha.baixou_em && linha.baixou_ultimo); const primeiro = linha.baixou_em;
    await base.registrarDownload(c.banco, 'g1', [ID('f1'), 'zip'], Date.now() + 5000);
    assert.deepEqual([...linha.baixadas].sort(), [ID('f1'), 'zip'].sort()); assert.equal(linha.baixou_em, primeiro, 'o primeiro download não muda');
    assert.deepEqual(await base.registrarDownload(c.banco, 'g1', 'lixo'), { registrado: 0 });
    assert.deepEqual(await base.registrarDownload(c.banco, 'g1', [ID('f2')], Date.parse(linha.expira_em) + 1), { registrado: 0 }, 'prazo vencido');
    const lista = await painel.listarEntregas(c.banco);
    assert.deepEqual([lista[0].baixadas, !!lista[0].baixou_em], [2, true]);
  });

  await caso('downloads: banco sem as colunas novas não derruba a lista nem o cliente', async () => {
    const c = cenario(); await c.fazer('entrega_pasta', { pasta_id: PASTA }); await c.previas(['f1', 'f2']); await c.fazer('entrega_liberar', { dias: 5 });
    assert.deepEqual(await base.registrarDownload(c.banco, 'g1', [ID('f1')]), { registrado: 0 });
    const lista = await painel.listarEntregas(c.banco); assert.equal(lista[0].baixadas, 0); assert.equal(lista[0].baixou_em, null);
  });

  console.log(`\n${total} testes passaram.`);
})().catch((e) => { console.error(e); process.exit(1); });
