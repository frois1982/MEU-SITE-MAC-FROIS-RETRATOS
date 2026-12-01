// Google Drive de mentira para os testes (não acessa conta nenhuma).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

const EU = 'dono@exemplo.test';
function mundo() {
  const itens = new Map(), props = {}, apagados = [], esperas = [];
  let criadas = 0;
  const chamadas = { lotes: 0, permissoes: 0, retiradas: 0 }, paginas = new Map();
  // Atraso do Google: por algumas consultas o link retirado ainda aparece.
  const permissoes = (x) => {
    const aindaAparece = x.atraso > 0 && x.retirado;
    if (aindaAparece) x.atraso--;
    return [{ id: 'dono', type: 'user' }, ...(x.acesso === 'LINK' || aindaAparece ? [{ id: 'anyoneWithLink', type: 'anyone' }] : [])];
  };
  const iterar = (l) => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
  const novo = (id, nome, pais, { pasta = true, dono = EU, lixo = false, acesso = 'PRIVATE' } = {}) => {
    const o = {
      id, nome, pais, pasta, acesso,
      getId: () => id, getName: () => o.nome, getSize: () => 1000, lixo, isTrashed: () => o.lixo, getOwner: () => ({ getEmail: () => dono }),
      getParents: () => iterar(o.pais.map((p) => itens.get(p))),
      getFiles: () => iterar([...itens.values()].filter((x) => !x.pasta && x.pais.includes(id))),
      getFolders: () => iterar([...itens.values()].filter((x) => x.pasta && x.pais.includes(id))),
      getFoldersByName: (n) => iterar([...itens.values()].filter((x) => x.pasta && x.pais.includes(id) && x.nome === n)),
      createFolder: (n) => novo('novo-' + (++criadas), n, [id]),
      makeCopy: (n, destino) => {
        assert.ok(!pasta, 'só arquivo é copiado');
        const c = novo('copia-de-um-arquivo-' + (++criadas), n, [destino.getId()], { pasta: false });
        c.origem = id; return c;
      },
      // Muda de pasta sem virar outro arquivo.
      moveTo: (destino) => { assert.ok(!pasta, 'só arquivo é movido'); o.pais = [destino.getId()]; return o; },
      setSharing: (a) => { if (a === 'PRIVATE') throw new Error('Acesso negado: DriveApp.'); o.acesso = a; },
    };
    itens.set(id, o); return o;
  };
  const ctx = {
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE', ANYONE_WITH_LINK: 'LINK' }, Permission: { VIEW: 'VIEW', NONE: 'NONE' },
      getFolderById: (id) => { const o = itens.get(id); if (!o || !o.pasta) throw new Error('não existe'); return o; },
      getFileById: (id) => { const o = itens.get(id); if (!o || o.pasta) throw new Error('não existe'); return o; },
    },
    Drive: {
      Files: {
        // Não existe "remove" de propósito: se o programa tentasse apagar de vez, o teste quebraria.
        update: (mudanca, id) => {
          assert.deepEqual(mudanca, { trashed: true }, 'a única mudança permitida é mandar para a lixeira');
          const o = itens.get(id);
          assert.equal(o.acesso, 'PRIVATE', 'não vai para a lixeira ainda aberta por link');
          o.lixo = true; apagados.push(id);
        },
        get: (id) => {
          const o = itens.get(id); if (!o) throw new Error('não existe');
          return { name: o.nome, parents: [...o.pais], trashed: !!o.lixo, thumbnailLink: o.pasta ? undefined : `https://miniatura.invalid/${id}=s220` };
        },
        // Como o Drive: devolve os filhos em lotes, já com as permissões (a menos que o item seja "semLista").
        list: (o) => {
          chamadas.lotes++;
          const pai = o.q.match(/^'([^']+)' in parents/)[1];
          const filhos = [...itens.values()].filter((x) => x.pais.includes(pai) && !x.lixo);
          const i = Number(o.pageToken || 0), n = o.pageSize || 100;
          return {
            nextPageToken: i + n < filhos.length ? String(i + n) : undefined,
            files: filhos.slice(i, i + n).map((x) => ({
              id: x.id, name: x.nome, mimeType: x.pasta ? 'application/vnd.google-apps.folder' : 'image/jpeg',
              size: x.pasta ? undefined : String(x.getSize()),
              permissions: x.semLista ? undefined : permissoes(x),
            })),
          };
        },
      },
      Permissions: {
        // Uma página por permissão, para exercitar a paginação.
        list: (id, o = {}) => {
          chamadas.permissoes++;
          const p = Number(o.pageToken || 0);
          // As permissões são lidas uma vez por consulta, na primeira página.
          if (p === 0) paginas.set(id, permissoes(itens.get(id)));
          const todas = paginas.get(id);
          return { permissions: [todas[p]], nextPageToken: p + 1 < todas.length ? String(p + 1) : undefined };
        },
        remove: (id, perm) => {
          chamadas.retiradas++;
          assert.equal(perm, 'anyoneWithLink', 'só o acesso por link pode ser removido');
          const o = itens.get(id);
          if (o.presa) throw new Error('recusado');
          o.acesso = 'PRIVATE';
          o.retirado = true;
          if (o.jaSaiu) throw new Error('Permission not found'); // o Google já tinha propagado a retirada da pasta
        },
      },
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, getProperties: () => ({ ...props }), deleteProperty: (k) => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { sleep: (ms) => { esperas.push(ms); }, DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (a, t) => [...require('crypto').createHash(a).update(t).digest()] },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => t }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => EU }) },
    Logger: { log() {} }, ScriptApp: {},
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'Codigo.gs'), 'utf8'), ctx);
  const raiz = ctx.RAIZ_ID;
  novo('meu-drive', 'Meu Drive', []);
  novo(raiz, 'Mac Frois - Entregas', ['meu-drive']);
  return { ctx, novo, itens, props, apagados, esperas, chamadas, raiz };
}

module.exports = { mundo };
