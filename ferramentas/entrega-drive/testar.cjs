// Testa o Codigo.gs com um Google Drive de mentira (não acessa conta nenhuma). Uso: node ferramentas/entrega-drive/testar.cjs
const assert = require('assert');

const { mundo } = require('./drive-de-mentira.cjs');

const DIA = 86400000, MIN = 60000, T0 = Date.UTC(2027, 0, 10);
let total = 0;
const caso = (nome, fn) => { fn(); total++; console.log('ok  ' + nome); };

caso('libera, mantém aberta no prazo e fecha quando vence (pasta e arquivos)', () => {
  const m = mundo(); const p = m.novo('c1', '2027-01 Cliente', [m.raiz]);
  const f = m.novo('f1', 'a.jpg', ['c1'], { pasta: false, acesso: 'LINK' });
  m.ctx.liberar('c1', 10, T0); assert.equal(p.acesso, 'LINK');
  m.ctx.rotina(T0 + 10 * DIA - 1); assert.equal(p.acesso, 'LINK');
  m.ctx.rotina(T0 + 10 * DIA); assert.equal(p.acesso, 'PRIVATE'); assert.equal(f.acesso, 'PRIVATE');
});

caso('cliente usa dias, nunca minutos', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]);
  const e = m.ctx.liberar('c1', 5, T0); assert.equal(e.ate - T0, 5 * DIA); assert.equal(e.apagarEm - T0, 90 * DIA);
});

caso('exclusão vem desligada: aos 90 dias só avisa', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]); m.ctx.liberar('c1', 15, T0);
  const r = m.ctx.rotina(T0 + 91 * DIA); assert.deepEqual(m.apagados, []); assert.ok(r.some((l) => l.startsWith('iria para a lixeira')));
});

caso('ligada, apaga só depois de 90 dias e uma única vez', () => {
  const m = mundo(); m.props.APAGAR = 'sim'; m.novo('c1', 'Cliente', [m.raiz]); m.ctx.liberar('c1', 15, T0);
  m.ctx.rotina(T0 + 90 * DIA - 1); assert.deepEqual(m.apagados, []);
  m.ctx.rotina(T0 + 90 * DIA); m.ctx.rotina(T0 + 95 * DIA); assert.deepEqual(m.apagados, ['c1']);
});

caso('modo "teste" apaga pasta ZZ e poupa a de cliente', () => {
  const m = mundo(); m.props.APAGAR = 'teste';
  m.novo('z1', 'ZZ Ensaio', [m.raiz]); m.novo('c1', 'Cliente', [m.raiz]);
  m.ctx.liberar('z1', 2, T0); m.ctx.liberar('c1', 2, T0);
  m.ctx.rotina(T0 + 200 * DIA); assert.deepEqual(m.apagados, ['z1']);
});

caso('renovar não adia a exclusão nem passa dela', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]); m.ctx.liberar('c1', 15, T0);
  const e = m.ctx.liberar('c1', 15, T0 + 80 * DIA); assert.equal(e.apagarEm, T0 + 90 * DIA); assert.equal(e.ate, T0 + 90 * DIA);
  assert.throws(() => m.ctx.liberar('c1', 5, T0 + 90 * DIA), /guarda/);
});

caso('recusa prazo fora de 1 a 15 dias', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]);
  for (const d of [0, 16, 2.5, NaN, '10']) assert.throws(() => m.ctx.liberar('c1', d, T0), /prazo de download/);
});

caso('recusa a raiz, o Meu Drive, pastas de fora, netas, com dois pais, na lixeira ou de outra pessoa', () => {
  const m = mundo();
  m.novo('fora', 'Originais', ['meu-drive']); m.novo('c1', 'Cliente', [m.raiz]); m.novo('neta', 'Sub', ['c1']);
  m.novo('dois', 'Duplo', [m.raiz, 'meu-drive']); m.novo('lixo', 'Velha', [m.raiz], { lixo: true }); m.novo('alheia', 'Outra', [m.raiz], { dono: 'x@exemplo.test' });
  for (const id of [m.raiz, 'meu-drive', 'fora', 'neta', 'dois', 'lixo', 'alheia', '']) assert.throws(() => m.ctx.liberar(id, 5, T0), undefined, id);
});

caso('pasta movida para fora depois de liberada não é apagada, e a falha é avisada', () => {
  const m = mundo(); m.props.APAGAR = 'sim'; const p = m.novo('c1', 'Cliente', [m.raiz]); m.ctx.liberar('c1', 5, T0);
  p.pais = ['meu-drive'];
  assert.throws(() => m.ctx.rotina(T0 + 100 * DIA), /Falhou/); assert.deepEqual(m.apagados, []);
});

caso('pasta de teste renomeada para cliente não é apagada pelo relógio de minutos', () => {
  const m = mundo(); m.props.APAGAR = 'sim'; const p = m.novo('z1', 'ZZ Ensaio', [m.raiz]); m.ctx.liberar('z1', 2, T0);
  p.nome = 'Cliente de verdade';
  assert.throws(() => m.ctx.rotina(T0 + 10 * MIN), /mudou de nome/); assert.deepEqual(m.apagados, []);
});

caso('só mexe no que foi liberado: pasta não registrada fica intacta', () => {
  const m = mundo(); m.props.APAGAR = 'sim'; const s = m.novo('solta', 'Sem registro', [m.raiz], { acesso: 'LINK' });
  m.ctx.rotina(T0 + 500 * DIA); assert.deepEqual(m.apagados, []); assert.equal(s.acesso, 'LINK');
});

caso('permissão que já saiu por herança não vira falha', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]);
  const f = m.novo('f1', 'a.jpg', ['c1'], { pasta: false, acesso: 'LINK' }); f.jaSaiu = true;
  m.ctx.liberar('c1', 1, T0); m.ctx.rotina(T0 + 2 * DIA);
  assert.equal(JSON.parse(m.props['entrega:c1']).status, 'encerrada');
});

caso('se um arquivo continuar aberto, avisa e não dá a entrega por encerrada', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]);
  const f = m.novo('f1', 'a.jpg', ['c1'], { pasta: false, acesso: 'LINK' }); f.presa = true;
  m.ctx.liberar('c1', 1, T0);
  assert.throws(() => m.ctx.rotina(T0 + 2 * DIA), /continua aberto/);
  assert.equal(JSON.parse(m.props['entrega:c1']).status, 'liberada');
});

caso('Google demora a mostrar o acesso retirado (visto no teste real): espera e conclui', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]);
  const f = m.novo('z1', 'todas.zip', ['c1'], { pasta: false, acesso: 'LINK' }); f.atraso = 2;
  m.ctx.liberar('c1', 5, T0);
  const e = m.ctx.encerrar('c1', T0 + 1); assert.equal(e.status, 'encerrada'); assert.equal(f.acesso, 'PRIVATE');
  assert.ok(m.esperas.length >= 1 && m.esperas.length <= 4);
});

caso('atraso maior que a espera: avisa, e a rotina seguinte conclui', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]);
  const f = m.novo('z1', 'todas.zip', ['c1'], { pasta: false, acesso: 'LINK' }); f.atraso = 20;
  m.ctx.liberar('c1', 5, T0);
  assert.throws(() => m.ctx.encerrar('c1', T0 + 1), /continua aberto: todas.zip/); assert.equal(m.esperas.length, 6);
  f.atraso = 0; assert.ok(m.ctx.rotina(T0 + 6 * DIA).some((l) => l.startsWith('acesso retirado')));
});

/** Cliente com muitas fotos, divididas em 3 salas. "mudar" ajusta cada arquivo. */
const pastaGrande = (quantas, mudar = () => {}) => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]);
  const fotos = [];
  for (let sala = 0; sala < 3; sala++) m.novo('s' + sala, 'Sala ' + sala, ['c1']);
  for (let i = 0; i < quantas; i++) {
    const f = m.novo('foto' + i, 'foto ' + i + '.jpg', ['s' + (i % 3)], { pasta: false });
    mudar(f, i); fotos.push(f);
  }
  m.ctx.liberar('c1', 5, T0);
  return { m, fotos };
};

caso('600 fotos: confere em lotes, sem consultar arquivo por arquivo', () => {
  const { m } = pastaGrande(600);
  assert.equal(m.ctx.encerrar('c1', T0 + 1).status, 'encerrada');
  // 1 lote da pasta do cliente + 2 por sala (200 fotos, 100 por lote). As consultas avulsas são só as da pasta do cliente.
  assert.equal(m.chamadas.lotes, 7); assert.ok(m.chamadas.permissoes <= 6, String(m.chamadas.permissoes));
  assert.equal(m.chamadas.retiradas, 1); assert.equal(m.esperas.length, 0);
});

caso('600 fotos com o Google atrasado: espera uma vez, sem retirar uma por uma', () => {
  const { m } = pastaGrande(600, (f) => { f.retirado = true; f.atraso = 1; });
  assert.equal(m.ctx.encerrar('c1', T0 + 1).status, 'encerrada');
  assert.equal(m.chamadas.retiradas, 1); assert.equal(m.esperas.length, 1); assert.equal(m.chamadas.lotes, 14);
});

caso('Google fechando aos poucos: enquanto o número cai, só espera', () => {
  const { m } = pastaGrande(300, (f, i) => { f.retirado = true; f.atraso = 1 + Math.floor(i / 60); });
  assert.equal(m.ctx.encerrar('c1', T0 + 1).status, 'encerrada');
  assert.equal(m.chamadas.retiradas, 1); assert.equal(m.esperas.length, 5);
});

caso('passada a espera máxima, fecha arquivo por arquivo mesmo com o Google avançando', () => {
  const { m } = pastaGrande(90, (f, i) => { f.retirado = true; f.acesso = 'LINK'; f.atraso = 0; });
  m.ctx.ESPERA_PELO_GOOGLE_MS = -1;
  assert.equal(m.ctx.encerrar('c1', T0 + 1).status, 'encerrada');
  assert.equal(m.chamadas.retiradas, 91); assert.equal(m.esperas.length, 1);
});

caso('arquivos compartilhados um a um, no meio de muitos, também são fechados', () => {
  const { m, fotos } = pastaGrande(450, (f, i) => { if (i % 150 === 149) f.acesso = 'LINK'; });
  m.ctx.encerrar('c1', T0 + 1);
  assert.ok(fotos.every((f) => f.acesso === 'PRIVATE')); assert.equal(m.chamadas.retiradas, 4);
});

caso('se o lote vier sem as permissões, pergunta pelo arquivo: não dá por fechado no escuro', () => {
  const { m, fotos } = pastaGrande(30, (f, i) => { if (i === 17) { f.acesso = 'LINK'; f.semLista = true; } });
  m.ctx.encerrar('c1', T0 + 1); assert.equal(fotos[17].acesso, 'PRIVATE');
});

caso('lista incompleta do Drive não conta como fechado', () => {
  const { m } = pastaGrande(10);
  const listar = m.ctx.Drive.Files.list; m.ctx.Drive.Files.list = (o) => ({ ...listar(o), incompleteSearch: true });
  assert.throws(() => m.ctx.encerrar('c1', T0 + 1), /lista completa/); assert.equal(m.ctx.ler_('c1').status, 'liberada');
});

caso('muitos arquivos presos: mensagem curta, e a entrega não é dada por encerrada', () => {
  const { m } = pastaGrande(120, (f) => { f.acesso = 'LINK'; f.presa = true; });
  assert.throws(() => m.ctx.encerrar('c1', T0 + 1), (e) => /e mais 110$/.test(e.message) && e.message.length < 900);
  assert.equal(m.ctx.ler_('c1').status, 'liberada');
});

caso('perto do limite de tempo do Google, para avisando, e depois retoma', () => {
  const { m, fotos } = pastaGrande(50, (f) => { f.acesso = 'LINK'; });
  m.ctx.LIMITE_AO_FECHAR_MS = -1;
  assert.throws(() => m.ctx.encerrar('c1', T0 + 1), /continua aberto/); assert.equal(m.chamadas.retiradas, 1);
  m.ctx.LIMITE_AO_FECHAR_MS = 60000;
  m.ctx.encerrar('c1', T0 + 2); assert.ok(fotos.every((f) => f.acesso === 'PRIVATE'));
});

caso('aos 90 dias a pasta vai para a lixeira, continua existindo e não volta a ser liberada', () => {
  const m = mundo(); m.props.APAGAR = 'sim'; const p = m.novo('c1', 'Cliente', [m.raiz]); m.ctx.liberar('c1', 15, T0);
  assert.ok(m.ctx.rotina(T0 + 90 * DIA).includes('movida para a lixeira: Cliente'));
  assert.ok(m.itens.has('c1')); assert.equal(p.isTrashed(), true); assert.equal(p.acesso, 'PRIVATE');
  assert.throws(() => m.ctx.liberar('c1', 5, T0 + 91 * DIA), /lixeira/);
});

caso('se alguém compartilhou de novo depois de fechada, fecha antes de mandar para a lixeira', () => {
  const m = mundo(); m.props.APAGAR = 'sim'; const p = m.novo('c1', 'Cliente', [m.raiz]); m.ctx.liberar('c1', 5, T0);
  m.ctx.rotina(T0 + 6 * DIA); p.acesso = 'LINK';
  m.ctx.rotina(T0 + 90 * DIA); assert.equal(p.acesso, 'PRIVATE'); assert.equal(p.isTrashed(), true);
});

caso('pasta fechada que foi para a lixeira na mão não gera falha de hora em hora', () => {
  const m = mundo(); const p = m.novo('c1', 'Cliente', [m.raiz]); m.ctx.liberar('c1', 5, T0);
  m.ctx.rotina(T0 + 6 * DIA); p.lixo = true;
  m.ctx.rotina(T0 + 7 * DIA); // dentro dos 90 dias: nem consulta
  assert.ok(m.ctx.rotina(T0 + 90 * DIA).includes('já estava na lixeira: Cliente'));
  assert.deepEqual(m.ctx.rotina(T0 + 91 * DIA), []); assert.deepEqual(m.apagados, []);
});

caso('ligar a regra pelo editor muda só essa chave', () => {
  const m = mundo(); m.props.CHAVE = 'x'; m.ctx.ligarLixeira(); assert.deepEqual(m.props, { CHAVE: 'x', APAGAR: 'sim' });
});

caso('uma falha não impede as outras entregas', () => {
  const m = mundo(); const a = m.novo('a', 'A', [m.raiz]); const b = m.novo('b', 'B', [m.raiz]);
  m.ctx.liberar('a', 1, T0); m.ctx.liberar('b', 1, T0); m.itens.delete('a');
  assert.throws(() => m.ctx.rotina(T0 + 2 * DIA), /Falhou em 1/); assert.equal(b.acesso, 'PRIVATE');
});

caso('chamada pelo gatilho do Google (recebe um objeto) usa o relógio atual', () => {
  const m = mundo(); const p = m.novo('c1', 'Cliente', [m.raiz]); m.ctx.liberar('c1', 5);
  m.ctx.rotina({ triggerUid: '1' }); assert.equal(p.acesso, 'LINK');
});

const SENHA = 'x'.repeat(40);
const pedir = (m, p) => JSON.parse(m.ctx.doPost({ postData: { contents: JSON.stringify(p) } }));

caso('site: sem a senha certa, nada acontece (nem antes de ela ser configurada)', () => {
  const m = mundo(); const p = m.novo('c1', 'Cliente', [m.raiz]);
  assert.match(pedir(m, { acao: 'liberar', pasta: 'c1', dias: 5, chave: '' }).erro, /não foi configurada/);
  m.props.CHAVE = SENHA;
  for (const chave of [undefined, '', 'errada', SENHA + 'y']) assert.match(pedir(m, { acao: 'liberar', pasta: 'c1', dias: 5, chave }).erro, /recusado/);
  assert.equal(p.acesso, 'PRIVATE'); assert.equal(m.props['entrega:c1'], undefined);
});

caso('site: não existe pedido de apagar nem de rodar a rotina', () => {
  const m = mundo(); m.props.CHAVE = SENHA; m.props.APAGAR = 'sim'; m.novo('c1', 'Cliente', [m.raiz]);
  for (const acao of ['apagar', 'remover', 'rotina', 'instalarRotina', undefined]) assert.match(pedir(m, { acao, pasta: 'c1', agora: 9e15, chave: SENHA }).erro, /desconhecido/);
  assert.deepEqual(m.apagados, []);
});

caso('site: lista e confere fotos, salas e ZIP, ignorando o resto', () => {
  const m = mundo(); m.props.CHAVE = SENHA;
  m.novo('c1', 'Cliente', [m.raiz]); m.novo('s1', 'Estúdio', ['c1']);
  m.novo('f2', 'foto 10.jpg', ['c1'], { pasta: false }); m.novo('f1', 'foto 2.JPG', ['c1'], { pasta: false });
  m.novo('z', 'todas.zip', ['c1'], { pasta: false }); m.novo('x', 'notas.txt', ['c1'], { pasta: false }); m.novo('f3', 'a.jpeg', ['s1'], { pasta: false });
  assert.deepEqual(pedir(m, { acao: 'pastas', chave: SENHA }).dados.map((p) => p.id), ['c1']);
  const d = pedir(m, { acao: 'conferir', pasta: 'c1', chave: SENHA }).dados;
  assert.deepEqual(d.arquivos.map((a) => [a.nome, a.tipo, a.sala]), [['foto 2.JPG', 'foto', ''], ['foto 10.jpg', 'foto', ''], ['todas.zip', 'zip', ''], ['a.jpeg', 'foto', 'Estúdio']]);
  assert.equal(pedir(m, { acao: 'conferir', pasta: 'meu-drive', chave: SENHA }).ok, false);
});

caso('site: libera e encerra antes do prazo, sem adiar a exclusão', () => {
  const m = mundo(); m.props.CHAVE = SENHA; const p = m.novo('c1', 'Cliente', [m.raiz]);
  const l = pedir(m, { acao: 'liberar', pasta: 'c1', dias: 15, chave: SENHA }).dados; assert.equal(p.acesso, 'LINK');
  const f = pedir(m, { acao: 'encerrar', pasta: 'c1', chave: SENHA }).dados;
  assert.equal(p.acesso, 'PRIVATE'); assert.equal(f.status, 'encerrada'); assert.ok(f.ate <= l.ate); assert.equal(f.apagarEm, l.apagarEm);
});

caso('pasta do cliente: nasce com "Escolha", "Tratamento" e "Entrega", sem nada compartilhado, e repetir não duplica', () => {
  const m = mundo(); const r = m.ctx.criarPasta('  Maria  da/Silva ');
  assert.equal(r.nome, 'Maria da Silva'); assert.equal(r.criada, true);
  const dona = [...m.itens.values()].filter((x) => x.pais.includes(m.raiz)); assert.equal(dona.length, 1);
  const dentro = [...m.itens.values()].filter((x) => x.pais.includes(dona[0].id));
  assert.deepEqual(dentro.map((x) => x.nome).sort(), ['Entrega', 'Escolha', 'Tratamento']);
  assert.ok([dona[0], ...dentro].every((x) => x.acesso === 'PRIVATE'));
  assert.equal(r.id, dentro.find((x) => x.nome === 'Entrega').id);
  const de_novo = m.ctx.criarPasta('maria da silva');
  assert.deepEqual([de_novo.id, de_novo.nome, de_novo.criada], [r.id, 'Maria da Silva', false]);
  assert.equal([...m.itens.values()].filter((x) => x.pais.includes(m.raiz)).length, 1);
  assert.throws(() => m.ctx.criarPasta(' '), /nome/);
});

caso('pasta do cliente: a lista mostra o nome dele e o código da subpasta "Entrega"; pasta antiga segue valendo', () => {
  const m = mundo(); const r = m.ctx.criarPasta('Maria'); m.novo('velha', 'Joana', [m.raiz]);
  const lista = JSON.parse(JSON.stringify(m.ctx.listarPastas()));
  assert.deepEqual(lista.map((p) => [p.nome, p.id]).sort(), [['Joana', 'velha'], ['Maria', r.id]]);
  assert.equal(m.ctx.criarPasta('Joana').id, 'velha');
  assert.equal([...m.itens.values()].filter((x) => x.pais.includes('velha')).length, 0);
});

caso('pasta do cliente: só a "Entrega" vai ao ar e à lixeira; a parte privada nunca é aberta, lida nem apagada', () => {
  const m = mundo(); m.props.APAGAR = 'sim'; const r = m.ctx.criarPasta('Maria');
  const dona = [...m.itens.values()].find((x) => x.nome === 'Maria');
  const privada = [...m.itens.values()].find((x) => x.nome === 'Escolha');
  const entrega = m.itens.get(r.id);
  m.novo('f1', 'final.jpg', [r.id], { pasta: false }); const bruta = m.novo('s1', 'bruta.jpg', [privada.id], { pasta: false });
  assert.deepEqual([...m.ctx.conferirPasta(r.id).arquivos].map((x) => x.nome), ['final.jpg']);
  assert.equal(m.ctx.conferirPasta(r.id).nome, 'Maria');
  for (const id of [dona.id, privada.id]) {
    assert.throws(() => m.ctx.liberar(id, 5, T0), undefined, id);
    assert.throws(() => m.ctx.conferirPasta(id), undefined, id);
  }
  const e = m.ctx.liberar(r.id, 5, T0);
  assert.equal(e.nome, 'Maria'); assert.equal(e.teste, false); assert.equal(e.ate - T0, 5 * DIA);
  assert.equal(entrega.acesso, 'LINK');
  for (const x of [dona, privada, bruta]) assert.equal(x.acesso, 'PRIVATE');
  m.ctx.rotina(T0 + 5 * DIA); assert.equal(entrega.acesso, 'PRIVATE');
  m.ctx.rotina(T0 + 90 * DIA); assert.deepEqual(m.apagados, [r.id]); assert.equal(dona.lixo, false); assert.equal(privada.lixo, false);
});

caso('pasta do cliente que volta depois de uma entrega ganha "(2)", e ZZ usa o relógio de teste', () => {
  const m = mundo(); const um = m.ctx.criarPasta('ZZ Ensaio'); const e = m.ctx.liberar(um.id, 5, T0);
  assert.equal(e.teste, true); assert.equal(e.ate - T0, 5 * MIN);
  const dois = m.ctx.criarPasta('ZZ Ensaio'); assert.equal(dois.nome, 'ZZ Ensaio (2)'); assert.notEqual(dois.id, um.id);
});

caso('subpasta chamada "Entrega" só vale logo abaixo da pasta do cliente', () => {
  const m = mundo(); m.novo('c1', 'Cliente', [m.raiz]); m.novo('sub', 'Outra', ['c1']); m.novo('funda', 'Entrega', ['sub']);
  m.novo('fora', 'Fora', ['meu-drive']); m.novo('longe', 'Entrega', ['fora']);
  for (const id of ['funda', 'longe', 'sub']) assert.throws(() => m.ctx.liberar(id, 5, T0), undefined, id);
});

caso('site: criar pasta exige a senha', () => {
  const m = mundo(); m.props.CHAVE = SENHA;
  assert.equal(pedir(m, { acao: 'criar_pasta', nome: 'Maria', chave: 'errada' }).ok, false);
  assert.equal([...m.itens.values()].filter((x) => x.pais.includes(m.raiz)).length, 0);
  assert.equal(pedir(m, { acao: 'criar_pasta', nome: 'Maria', chave: SENHA }).dados.criada, true);
});

/** Cliente com fotos na "Escolha"; devolve atalhos para olhar as pastas. */
const comEnsaio = (nomes) => {
  const m = mundo(); const r = m.ctx.criarPasta('Maria');
  const por = (nome) => [...m.itens.values()].find((x) => x.pasta && x.nome === nome);
  const escolha = por('Escolha');
  const fotos = nomes.map((n, i) => m.novo('e' + i, n, [escolha.id], { pasta: false }));
  const no = (pasta) => [...m.itens.values()].filter((x) => !x.pasta && !x.lixo && pasta && x.pais.includes(pasta.id)).map((x) => x.nome).sort();
  return { m, id: r.id, por, escolha, fotos, no };
};
const simples = (x) => JSON.parse(JSON.stringify(x));

caso('escolha: lista só as fotos .jpg, inclusive de subpastas, na ordem dos números', () => {
  const c = comEnsaio(['foto-10.jpg', 'foto-2.JPG', 'leia.txt', 'bruta.cr3']);
  c.m.novo('sub', 'Parte 2', [c.escolha.id]); c.m.novo('e9', 'foto-30.jpeg', ['sub'], { pasta: false });
  const r = simples(c.m.ctx.listarEscolha(c.id));
  assert.equal(r.nome, 'Maria');
  assert.deepEqual(r.fotos.map((f) => f.nome), ['foto-2.JPG', 'foto-10.jpg', 'foto-30.jpeg']);
});

caso('escolha: só se chega a ela pelo código da "Entrega"; pasta antiga ou outra pasta é recusada', () => {
  const c = comEnsaio(['a.jpg']); c.m.novo('velha', 'Joana', [c.m.raiz]);
  for (const id of ['velha', c.escolha.id, c.por('Maria').id, c.por('Tratamento').id, c.m.raiz]) {
    assert.throws(() => c.m.ctx.listarEscolha(id), undefined, id);
    assert.throws(() => c.m.ctx.separar(id, ['a.jpg']), undefined, id);
  }
});

caso('escolha: as cópias para a galeria saem com 1600 e 640, só de fotos que estão nela', () => {
  const c = comEnsaio(['a.jpg']); const pedidos = [];
  c.m.novo('sub', 'Parte 2', [c.escolha.id]); c.m.novo('dentro', 'b.jpg', ['sub'], { pasta: false });
  c.m.novo('final', 'c.jpg', [c.id], { pasta: false });
  Object.assign(c.m.ctx.Utilities, { base64Encode: (x) => Buffer.from(x).toString('base64') });
  c.m.ctx.ScriptApp.getOAuthToken = () => 'ficha';
  const juntas = [];
  const busca = (url) => { pedidos.push(url); return { getResponseCode: () => 200, getContent: () => [1] }; };
  c.m.ctx.UrlFetchApp = { fetch: busca, fetchAll: (l) => { juntas.push(l.length); return l.map((p) => { assert.equal(p.headers.Authorization, 'Bearer ficha'); return busca(p.url); }); } };
  const r = simples(c.m.ctx.miniaturasDaEscolha(c.id, ['e0', 'dentro']));
  assert.deepEqual(r.map((x) => x.nome), ['a.jpg', 'b.jpg']);
  assert.deepEqual(pedidos.map((u) => u.split('=s')[1]), ['1600', '640', '1600', '640']);
  assert.deepEqual(juntas, [4], 'as cópias de um pedido são buscadas todas juntas');
  assert.throws(() => c.m.ctx.miniaturasDaEscolha(c.id, ['final']), /não está/);
  assert.throws(() => c.m.ctx.miniaturas(c.id, ['e0']), /não está/);
  assert.throws(() => c.m.ctx.miniaturasDaEscolha(c.id, Array(7).fill('e0')), /1 a 6/);
});

caso('separar: copia só as escolhidas para o "Tratamento"; a "Escolha" continua completa e nada é compartilhado', () => {
  const c = comEnsaio(['F 1.jpg', 'F 2.jpg', 'F 3.jpg']);
  const r = simples(c.m.ctx.separar(c.id, ['F 1.jpg', 'f 3.JPG']));
  assert.deepEqual(r, { copiadas: 2, jaEstavam: 0, jaNaEntrega: 0, naoAchadas: [], repetidas: [], restam: 0 });
  assert.deepEqual(c.no(c.por('Tratamento')), ['F 1.jpg', 'F 3.jpg']);
  assert.deepEqual(c.no(c.escolha), ['F 1.jpg', 'F 2.jpg', 'F 3.jpg']);
  assert.deepEqual(c.no(c.m.itens.get(c.id)), []);
  assert.ok([...c.m.itens.values()].every((x) => x.acesso === 'PRIVATE'));
  assert.deepEqual(c.m.apagados, []);
});

caso('separar de novo não sobrescreve o que está no "Tratamento", mesmo organizado em subpasta', () => {
  const c = comEnsaio(['a.jpg', 'b.jpg', 'c.jpg']);
  c.m.ctx.separar(c.id, ['a.jpg', 'b.jpg']);
  const trat = c.por('Tratamento');
  const b = [...c.m.itens.values()].find((x) => x.nome === 'b.jpg' && x.pais.includes(trat.id));
  c.m.novo('prontas', 'Prontas', [trat.id]); b.pais.splice(0, 1, 'prontas');
  const r = simples(c.m.ctx.separar(c.id, ['a.jpg', 'b.jpg', 'c.jpg', 'c.jpg']));
  assert.deepEqual([r.copiadas, r.jaEstavam], [1, 2]);
  assert.deepEqual(c.no(trat), ['a.jpg', 'c.jpg']);
});

caso('separar avisa o que não achou e o que tem dois arquivos com o mesmo nome (não copia nenhum dos dois)', () => {
  const c = comEnsaio(['a.jpg', 'dupla.jpg', 'x.jpeg']);
  c.m.novo('sub', 'Outra', [c.escolha.id]); c.m.novo('d2', 'dupla.jpg', ['sub'], { pasta: false });
  const r = simples(c.m.ctx.separar(c.id, ['a.jpg', 'dupla.jpg', 'sumiu.jpg', 'x.jpg']));
  assert.deepEqual([r.copiadas, r.naoAchadas, r.repetidas], [2, ['sumiu.jpg'], ['dupla.jpg']]);
  assert.deepEqual(c.no(c.por('Tratamento')), ['a.jpg', 'x.jpeg']);
});

caso('separar cria o "Tratamento" para quem ainda não tem, e para a tempo, completando no pedido seguinte', () => {
  const c = comEnsaio(['a.jpg', 'b.jpg', 'c.jpg']);
  c.por('Tratamento').lixo = true; c.por('Tratamento').nome = 'velho';
  c.m.ctx.TEMPO_DE_SEPARAR_MS = -1;
  const um = c.m.ctx.separar(c.id, ['a.jpg', 'b.jpg', 'c.jpg']);
  assert.deepEqual([um.copiadas, um.restam], [1, 2]);
  c.m.ctx.separar(c.id, ['a.jpg', 'b.jpg', 'c.jpg']); c.m.ctx.separar(c.id, ['a.jpg', 'b.jpg', 'c.jpg']);
  assert.deepEqual(c.no(c.por('Tratamento')), ['a.jpg', 'b.jpg', 'c.jpg']);
  assert.equal([...c.m.itens.values()].filter((x) => x.pasta && x.nome === 'Tratamento').length, 1);
});

caso('"Tratamento" nunca vai ao ar: nem direto, nem se for arrastado para dentro da "Entrega"', () => {
  const c = comEnsaio(['a.jpg']); const trat = c.por('Tratamento');
  assert.throws(() => c.m.ctx.liberar(trat.id, 5, T0));
  assert.throws(() => c.m.ctx.liberar(c.por('Maria').id, 5, T0));
  trat.pais.splice(0, 1, c.id);
  assert.throws(() => c.m.ctx.liberar(c.id, 5, T0), /não pode ficar dentro/);
  assert.throws(() => c.m.ctx.conferirPasta(c.id), /não pode ficar dentro/);
  assert.ok([...c.m.itens.values()].every((x) => x.acesso === 'PRIVATE'));
});

caso('site: os pedidos novos exigem a senha', () => {
  const c = comEnsaio(['a.jpg']); c.m.props.CHAVE = SENHA;
  for (const acao of ['escolha_listar', 'escolha_miniaturas', 'separar']) {
    assert.equal(pedir(c.m, { acao, pasta: c.id, ids: ['e0'], nomes: ['a.jpg'], chave: 'errada' }).ok, false);
  }
  assert.deepEqual(c.no(c.por('Tratamento')), []);
  assert.equal(pedir(c.m, { acao: 'escolha_listar', pasta: c.id, chave: SENHA }).dados.fotos.length, 1);
  assert.equal(pedir(c.m, { acao: 'separar', pasta: c.id, nomes: ['a.jpg'], chave: SENHA }).dados.copiadas, 1);
});

/** Separa e devolve as pastas, já com as fotos no "Tratamento". */
const tratadas = (nomes) => {
  const c = comEnsaio(nomes); c.m.ctx.separar(c.id, nomes);
  const trat = c.por('Tratamento'), entrega = c.m.itens.get(c.id);
  const arquivo = (pasta, nome) => [...c.m.itens.values()].find((x) => !x.pasta && x.nome === nome && x.pais.includes(pasta.id));
  return { ...c, trat, entrega, arquivo };
};

caso('mover: o mesmo arquivo passa do "Tratamento" para a "Entrega"; o Tratamento esvazia e a "Escolha" não muda', () => {
  const c = tratadas(['a.jpg', 'b.jpg', 'c.jpg']);
  c.m.novo('sub', 'Prontas', [c.trat.id]); c.arquivo(c.trat, 'c.jpg').pais.splice(0, 1, 'sub');
  const ids = [...c.m.itens.values()].filter((x) => !x.pasta).map((x) => x.getId()).sort();
  assert.deepEqual(simples(c.m.ctx.verTratamento(c.id)), { nome: 'Maria', fotos: 3, outros: 0, naEntrega: 0 });
  const r = simples(c.m.ctx.mover(c.id));
  assert.deepEqual(r, { movidas: 3, jaNaEntrega: [], repetidas: [], outros: [], restam: 0 });
  assert.deepEqual(c.no(c.entrega), ['a.jpg', 'b.jpg', 'c.jpg'], 'soltas, sem subpasta');
  assert.deepEqual(c.no(c.trat), []); assert.deepEqual(c.no(c.m.itens.get('sub')), []);
  assert.deepEqual(c.no(c.escolha), ['a.jpg', 'b.jpg', 'c.jpg']);
  assert.deepEqual([...c.m.itens.values()].filter((x) => !x.pasta).map((x) => x.getId()).sort(), ids, 'nada copiado nem apagado');
  assert.ok([...c.m.itens.values()].every((x) => x.acesso === 'PRIVATE')); assert.deepEqual(c.m.apagados, []);
  assert.equal(c.m.ctx.mover(c.id).movidas, 0);
});

caso('mover: o repetido e o que não é .jpg ficam no "Tratamento"; nada é sobrescrito', () => {
  const c = tratadas(['a.jpg', 'b.jpg', 'c.jpg']);
  c.m.novo('jaesta', 'A.JPG', [c.id], { pasta: false });
  c.m.novo('sub', 'Outra', [c.trat.id]); c.m.novo('b2', 'b.jpg', ['sub'], { pasta: false });
  c.m.novo('psd', 'c.psd', [c.trat.id], { pasta: false });
  const r = simples(c.m.ctx.mover(c.id));
  assert.deepEqual(r, { movidas: 1, jaNaEntrega: ['a.jpg'], repetidas: ['b.jpg', 'b.jpg'], outros: ['c.psd'], restam: 0 });
  assert.deepEqual(c.no(c.entrega), ['A.JPG', 'c.jpg']);
  assert.deepEqual(c.no(c.trat), ['a.jpg', 'b.jpg', 'c.psd']);
});

caso('mover para a tempo e completa no pedido seguinte', () => {
  const c = tratadas(['a.jpg', 'b.jpg', 'c.jpg']); c.m.ctx.TEMPO_DE_SEPARAR_MS = -1;
  const um = c.m.ctx.mover(c.id); assert.deepEqual([um.movidas, um.restam], [1, 2]);
  c.m.ctx.mover(c.id); const tres = c.m.ctx.mover(c.id); assert.deepEqual([tres.movidas, tres.restam], [1, 0]);
  assert.deepEqual(c.no(c.entrega), ['a.jpg', 'b.jpg', 'c.jpg']);
});

caso('mover é recusado com a entrega no ar, com a "Entrega" compartilhada à mão, ou fora do modelo de três pastas', () => {
  const c = tratadas(['a.jpg']);
  c.m.ctx.liberar(c.id, 5, T0);
  assert.throws(() => c.m.ctx.mover(c.id), /no ar/);
  c.m.ctx.encerrar(c.id);
  c.entrega.acesso = 'LINK'; assert.throws(() => c.m.ctx.mover(c.id), /compartilhada/);
  c.entrega.acesso = 'PRIVATE';
  c.m.novo('velha', 'Joana', [c.m.raiz]);
  for (const id of ['velha', c.trat.id, c.escolha.id, c.por('Maria').id, c.m.raiz]) assert.throws(() => c.m.ctx.mover(id), undefined, id);
  assert.deepEqual(c.no(c.trat), ['a.jpg']);
  assert.equal(c.m.ctx.mover(c.id).movidas, 1, 'encerrada pode receber de novo');
});

caso('separar depois de mover não traz o original de volta para o "Tratamento"', () => {
  const c = tratadas(['a.jpg', 'b.jpg']); c.m.ctx.mover(c.id);
  const r = simples(c.m.ctx.separar(c.id, ['a.jpg', 'b.jpg']));
  assert.deepEqual([r.copiadas, r.jaEstavam, r.jaNaEntrega], [0, 0, 2]);
  assert.deepEqual(c.no(c.trat), []);
});

caso('site: contar e mover exigem a senha, e a lista de pastas diz quem tem a subpasta "Entrega"', () => {
  const c = tratadas(['a.jpg']); c.m.props.CHAVE = SENHA; c.m.novo('velha', 'Joana', [c.m.raiz]);
  for (const acao of ['tratamento_ver', 'mover']) assert.equal(pedir(c.m, { acao, pasta: c.id, chave: 'errada' }).ok, false);
  assert.deepEqual(c.no(c.trat), ['a.jpg']);
  assert.equal(pedir(c.m, { acao: 'tratamento_ver', pasta: c.id, chave: SENHA }).dados.fotos, 1);
  assert.equal(pedir(c.m, { acao: 'mover', pasta: c.id, chave: SENHA }).dados.movidas, 1);
  const lista = pedir(c.m, { acao: 'pastas', chave: SENHA }).dados;
  assert.deepEqual(lista.map((p) => [p.nome, p.subpasta]).sort(), [['Joana', false], ['Maria', true]]);
});

console.log(`\n${total} testes passaram.`);
