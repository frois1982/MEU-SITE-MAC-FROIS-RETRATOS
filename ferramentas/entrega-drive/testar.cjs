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

console.log(`\n${total} testes passaram.`);
