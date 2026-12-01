// Testa o ZIP aos pedaços e as cópias de exibição com um Google Drive de mentira (não acessa conta nenhuma).
// Uso: node ferramentas/entrega-drive/testar-zip.cjs   (precisa do Python, usado só para abrir o ZIP)
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const { mundo } = require('./drive-de-mentira.cjs');

const MB = 1024 * 1024, T0 = Date.UTC(2027, 0, 10, 15, 30);
const comSinal = (b) => Array.from(new Int8Array(b.buffer, b.byteOffset, b.length));
const semSinal = (l) => Buffer.from(Int8Array.from(l).buffer);

/** Um cliente com a pasta "Entrega", mais o envio retomável do Drive e a busca de miniaturas, tudo de mentira. */
function montar(fotos) {
  const m = mundo(), r = m.ctx.criarPasta('Maria');
  const arquivos = new Map(), sessoes = new Map(), pedidos = [];
  let n = 0, falharNo = 0;
  const por = (pai, nome, dados) => {
    const id = 'f' + (++n);
    const o = m.novo(id, nome, [pai], { pasta: false });
    o.getSize = () => o.dados.length; o.dados = dados; arquivos.set(id, o);
    return o;
  };
  const dentro = fotos.map(([nome, tamanho, sala]) => {
    let pai = r.id;
    if (sala) pai = ([...m.itens.values()].find((x) => x.pasta && x.nome === sala && x.pais.includes(r.id)) || m.novo('sala-' + sala, sala, [r.id])).id;
    return por(pai, nome, crypto.randomBytes(tamanho));
  });
  m.ctx.DriveApp.getFileById = (id) => ({ getBlob: () => ({ getBytes: () => comSinal(arquivos.get(id).dados) }) });
  Object.assign(m.ctx.Utilities, {
    newBlob: (t) => ({ getBytes: () => comSinal(Buffer.from(t, 'utf8')) }),
    base64Encode: (x) => (Array.isArray(x) ? semSinal(x) : Buffer.from(x)).toString('base64'),
  });
  m.ctx.ScriptApp.getOAuthToken = () => 'ficha-de-mentira';
  const listar = m.ctx.Drive.Files.list;
  m.ctx.Drive.Files.list = (o) => {
    if (!o.q.includes('appProperties has')) return listar(o);
    const pai = o.q.match(/^'([^']+)' in parents/)[1];
    return { files: [...m.itens.values()].filter((x) => x.pais.includes(pai) && !x.lixo && x.marcas?.zipAutomatico === 'sim').map((x) => ({ id: x.id, name: x.nome, size: String(x.dados.length), appProperties: x.marcas })) };
  };
  m.ctx.Drive.Files.update = (mudanca, id) => { assert.deepEqual(JSON.parse(JSON.stringify(mudanca)), { trashed: true }); m.itens.get(id).lixo = true; m.apagados.push(id); };
  // Como no Drive, o que está na lixeira some da listagem da pasta.
  const filhos = (id) => [...m.itens.values()].filter((x) => !x.pasta && x.pais.includes(id) && !x.lixo);
  for (const x of m.itens.values()) if (x.pasta) x.getFiles = () => { const l = filhos(x.id); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
  const resposta = (codigo, cabecalhos = {}, corpo = []) => ({ getResponseCode: () => codigo, getHeaders: () => cabecalhos, getContent: () => corpo, getContentText: () => '' });
  m.ctx.UrlFetchApp = {
    fetch: (url, o) => {
      assert.equal(o.headers.Authorization, 'Bearer ficha-de-mentira'); assert.equal(o.muteHttpExceptions, true);
      if (url.startsWith('https://miniatura.invalid/')) { pedidos.push(url); return resposta(200, {}, comSinal(Buffer.from(url.split('/').pop()))); }
      if (url.includes('uploadType=resumable')) {
        const pedido = JSON.parse(o.payload), sessao = 'https://envio.invalid/' + sessoes.size;
        sessoes.set(sessao, { pedido, total: Number(o.headers['X-Upload-Content-Length']), partes: [], tamanho: 0 });
        return resposta(200, { Location: sessao });
      }
      const s = sessoes.get(url);
      if (!s) return resposta(404);
      const faixa = o.headers['Content-Range'];
      const parcial = () => resposta(308, s.tamanho ? { Range: `bytes=0-${s.tamanho - 1}` } : {});
      if (faixa.startsWith('bytes */')) return s.tamanho === s.total ? resposta(200) : parcial();
      const [, a, b, total] = faixa.match(/^bytes (\d+)-(\d+)\/(\d+)$/).map(Number);
      assert.equal(total, s.total); assert.equal(a, s.tamanho, 'o pedaço começa onde o Drive parou'); assert.equal(o.payload.length, b - a + 1);
      if (b + 1 < total) assert.equal(o.payload.length % (256 * 1024), 0, 'pedaço do meio é múltiplo de 256 KB');
      assert.ok(o.payload.length <= 8 * MB);
      if (falharNo && --falharNo === 0) return resposta(500);
      s.partes.push(semSinal(o.payload)); s.tamanho = b + 1;
      if (s.tamanho < total) return parcial();
      const z = por(s.pedido.parents[0], s.pedido.name, Buffer.concat(s.partes)); z.marcas = s.pedido.appProperties;
      // pastas já preparadas acima usam a mesma listagem
      return resposta(200);
    },
  };
  const zips = () => filhos(r.id).filter((x) => x.nome.endsWith('.zip'));
  return { m, id: r.id, dentro, sessoes, pedidos, zips, por, falhar: (v) => { falharNo = v; } };
}

const ateFicarPronto = (c) => {
  let passos = 0, antes = -1, r;
  do { r = c.m.ctx.montarZip(c.id, Date.now()); passos++; assert.ok(r.enviado > antes || r.pronto, 'cada passo avança'); antes = r.enviado; assert.ok(passos < 60); } while (!r.pronto);
  return { r, passos };
};

/** Abre o ZIP com um programa de verdade e confere cada foto byte a byte. */
const conferirZip = (buffer, esperado) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-teste-'));
  const arquivo = path.join(pasta, 't.zip'); fs.writeFileSync(arquivo, buffer);
  const leitor = 'import zipfile,sys,json,hashlib; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps({i.filename: hashlib.sha256(z.read(i)).hexdigest() for i in z.infolist()}))';
  const dentro = JSON.parse(execFileSync('python', ['-I', '-c', leitor, arquivo]).toString());
  fs.rmSync(pasta, { recursive: true, force: true });
  assert.deepEqual(dentro, Object.fromEntries(esperado.map(([nome, dados]) => [nome, crypto.createHash('sha256').update(dados).digest('hex')])));
};

let total = 0;
const caso = (nome, fn) => { fn(); total++; console.log('ok  ' + nome); };
const FOTOS = [['DSC_1.jpg', 3 * MB + 17], ['DSC_2.jpg', 11 * MB + 5], ['DSC_3.jpg', 700], ['DSC_4.jpg', 5 * MB], ['Sala B/ignorar', 0]].slice(0, 4).concat([['DSC_5.jpg', 9 * MB + 1, 'Sala B']]);
const esperado = (c) => c.dentro.map((o, i) => [(FOTOS[i][2] ? FOTOS[i][2] + '/' : '') + o.nome, o.dados]);

caso('ZIP em um passo só: abre num programa de verdade e cada foto sai idêntica ao original', () => {
  const c = montar(FOTOS); c.m.ctx.TEMPO_DO_ZIP_MS = 1e9;
  const { passos } = ateFicarPronto(c); assert.equal(passos, 1);
  assert.deepEqual(c.zips().map((z) => z.nome), ['Maria - fotos em alta.zip']);
  conferirZip(c.zips()[0].dados, esperado(c));
});

caso('ZIP interrompido a cada pedaço e retomado: mesmo resultado, num único envio', () => {
  const c = montar(FOTOS); c.m.ctx.TEMPO_DO_ZIP_MS = -1;
  const { passos } = ateFicarPronto(c); assert.ok(passos >= 4, 'passos: ' + passos);
  assert.equal(c.sessoes.size, 1); conferirZip(c.zips()[0].dados, esperado(c));
  assert.equal(Object.keys(c.m.props).filter((k) => k.startsWith('zip:')).length, 0);
});

caso('falha do Drive no meio: o toque seguinte continua de onde parou', () => {
  const c = montar(FOTOS); c.m.ctx.TEMPO_DO_ZIP_MS = 1e9; c.falhar(3);
  assert.throws(() => c.m.ctx.montarZip(c.id), /não confirmou/);
  ateFicarPronto(c); assert.equal(c.sessoes.size, 1); conferirZip(c.zips()[0].dados, esperado(c));
});

caso('pedaço que termina em cima do índice do fim, e nome com acento', () => {
  // Uma foto que faz os cabeçalhos terminarem bem no limite dos 8 MB.
  for (const sobra of [-60, -10, 0, 10, 60]) {
    const nome = 'Ação.jpg', cabecalho = 30 + Buffer.byteLength(nome);
    const c = montar([[nome, 8 * MB - cabecalho + sobra]]); c.m.ctx.TEMPO_DO_ZIP_MS = -1;
    ateFicarPronto(c); conferirZip(c.zips()[0].dados, [[nome, c.dentro[0].dados]]);
  }
});

caso('o Drive demora a mostrar o ZIP pronto: espera, sem enviar tudo de novo', () => {
  const c = montar([['a.jpg', 1000]]);
  const listar = c.m.ctx.Drive.Files.list; let escondido = 3;
  c.m.ctx.Drive.Files.list = (o) => (o.q.includes('appProperties has') && escondido-- > 0 ? { files: [] } : listar(o));
  const passos = []; let r; do { r = c.m.ctx.montarZip(c.id); passos.push(r.pronto); assert.ok(passos.length < 8); } while (!r.pronto);
  assert.ok(passos.length > 1); assert.equal(c.sessoes.size, 1); assert.equal(c.zips().length, 1);
});

caso('pedir de novo sem mudança não refaz; foto nova refaz e manda o ZIP antigo para a lixeira', () => {
  const c = montar([['a.jpg', 1000], ['b.jpg', 2000]]); ateFicarPronto(c);
  const primeiro = c.zips()[0].id;
  assert.equal(c.m.ctx.montarZip(c.id).pronto, true); assert.equal(c.sessoes.size, 1);
  const manual = c.por(c.id, 'meu.zip', Buffer.from('do Mac'));
  c.por(c.id, 'c.jpg', crypto.randomBytes(300)); ateFicarPronto(c);
  assert.deepEqual(c.m.apagados, [primeiro], 'só o ZIP que o programa fez'); assert.equal(manual.lixo, false);
  assert.equal(c.zips().filter((z) => z.id !== manual.id).length, 1);
});

caso('não monta ZIP com a entrega no ar, nem na pasta do cliente ou na "Escolha"', () => {
  const c = montar([['a.jpg', 1000]]);
  const privada = [...c.m.itens.values()].find((x) => x.nome === 'Escolha');
  const dona = [...c.m.itens.values()].find((x) => x.nome === 'Maria');
  for (const id of [privada.id, dona.id]) assert.throws(() => c.m.ctx.montarZip(id));
  c.m.ctx.liberar(c.id, 5, T0);
  assert.throws(() => c.m.ctx.montarZip(c.id), /Encerre/); assert.equal(c.sessoes.size, 0);
});

caso('cópias de exibição: dois tamanhos, no máximo 4 por vez e só de fotos da entrega', () => {
  const c = montar([['a.jpg', 100], ['b.jpg', 100]]);
  const privada = [...c.m.itens.values()].find((x) => x.nome === 'Escolha');
  const bruta = c.por(privada.id, 'bruta.jpg', Buffer.from('x'));
  const r = JSON.parse(JSON.stringify(c.m.ctx.miniaturas(c.id, [c.dentro[0].id])));
  assert.equal(Buffer.from(r[0].grande, 'base64').toString(), `${c.dentro[0].id}=s2048`);
  assert.equal(Buffer.from(r[0].mini, 'base64').toString(), `${c.dentro[0].id}=s640`);
  for (const ids of [[bruta.id], [], [1, 2, 3, 4, 5]]) assert.throws(() => c.m.ctx.miniaturas(c.id, ids));
  assert.equal(c.pedidos.length, 2);
});

console.log(`\n${total} testes passaram.`);
