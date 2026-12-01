/**
 * Mac Frois · Entregas — automação das pastas de entrega no Google Drive (Google Apps Script).
 *
 * Cada cliente tem uma pasta em "Mac Frois - Entregas" com duas dentro: "Entrega" (só ela é compartilhada) e
 * "Arquivos do Mac" (nunca é compartilhada nem apagada por este programa). Pasta antiga, sem "Entrega", vale inteira.
 *
 * O que faz, SOMENTE nas pastas de entrega que foram liberadas por aqui:
 *   1. libera a pasta para "qualquer pessoa com o link" (só leitura);
 *   2. retira o acesso quando o prazo de download vence (no máximo 15 dias);
 *   3. aos 90 dias da liberação, move a pasta para a LIXEIRA (se a regra estiver ligada).
 *      Nunca apaga de vez: o Google remove da lixeira sozinho depois de 30 dias, e até lá dá para restaurar.
 *
 * Pastas de teste (nome começando com "ZZ ") usam MINUTOS no lugar de dias, para testar sem esperar.
 * Uma pasta de cliente nunca usa o relógio de teste.
 */

var RAIZ_ID = '10447BWwDtLDx3nkGN72RofErXlRpFc6V'; // pasta "Mac Frois - Entregas"
var PARADAS_ANTES_DE_INSISTIR = 2; // conferências seguidas sem avanço antes de fechar arquivo por arquivo
var ESPERA_PELO_GOOGLE_MS = 30 * 1000; // passado isso, fecha arquivo por arquivo mesmo que ainda esteja avançando
var MAX_INSISTENCIAS = 4; // rodadas arquivo por arquivo antes de dizer que continua aberto

var MAX_DIAS_DOWNLOAD = 15;
var DIAS_GUARDA = 90;
var GUARDA_DE_TESTE = 6; // nas pastas ZZ, apaga 6 minutos depois de liberar
var DIA_MS = 24 * 60 * 60 * 1000;
var MINUTO_MS = 60 * 1000;
var PREFIXO = 'entrega:';
var NOME_ENTREGA = 'Entrega';
var NOME_PRIVADA = 'Arquivos do Mac';
var TIPO_PASTA = 'application/vnd.google-apps.folder';
var LIMITE_AO_FECHAR_MS = 4 * 60 * 1000;

/* ——— Travas ——— */

/** A ida para a lixeira começa DESLIGADA. Valores: 'nao' (padrão), 'teste' (só pastas ZZ) ou 'sim'. */
function modoApagar_() {
  return PropertiesService.getScriptProperties().getProperty('APAGAR') || 'nao';
}

function ehTeste_(nome) {
  return nome.indexOf('ZZ ') === 0;
}

/** A única pasta acima desta (null se não houver ou se houver mais de uma). */
function paiUnico_(pasta) {
  var pais = pasta.getParents();
  var pai = pais.hasNext() ? pais.next() : null;
  return pai && !pais.hasNext() ? pai : null;
}

/** Primeira subpasta com esse nome que não esteja na lixeira. */
function subpasta_(pasta, nome) {
  var achadas = pasta.getFoldersByName(nome);
  while (achadas.hasNext()) {
    var s = achadas.next();
    if (!s.isTrashed()) return s;
  }
  return null;
}

/** A pasta do cliente: a própria (modelo antigo) ou a que está acima de "Entrega". null = não é pasta de entrega. */
function pastaDoCliente_(pasta) {
  var pai = paiUnico_(pasta);
  if (!pai) return null;
  if (pai.getId() === RAIZ_ID) return pasta;
  if (pasta.getName() !== NOME_ENTREGA) return null;
  var avo = paiUnico_(pai);
  return avo && avo.getId() === RAIZ_ID ? pai : null;
}

/** Nome para o registro e para o relógio de teste: sempre o do cliente. */
function nomeDaEntrega_(pasta) {
  var dona = pastaDoCliente_(pasta);
  return dona ? dona.getName() : pasta.getName();
}

/** Nunca compartilha a pasta do cliente inteira quando há uma parte privada dentro dela. */
function recusarComPrivada_(pasta) {
  if (subpasta_(pasta, NOME_PRIVADA) || subpasta_(pasta, NOME_ENTREGA)) {
    throw new Error('Escolha de novo a pasta no painel: a entrega é a subpasta "' + NOME_ENTREGA + '".');
  }
}

/** Devolve a pasta só se ela for uma entrega legítima: pasta do cliente (ou a "Entrega" dele), sua e fora da lixeira. */
function pastaSegura_(id) {
  if (!id || id === RAIZ_ID) throw new Error('Pasta não permitida: ' + id);
  var pasta = DriveApp.getFolderById(id);
  var dona = pastaDoCliente_(pasta);
  if (!dona) {
    throw new Error('Esta pasta não é uma entrega de "Mac Frois - Entregas": ' + pasta.getName());
  }
  if (pasta.isTrashed() || dona.isTrashed()) throw new Error('A pasta está na lixeira: ' + pasta.getName());
  var dono = pasta.getOwner();
  if (!dono || dono.getEmail() !== Session.getEffectiveUser().getEmail()) {
    throw new Error('A pasta não é sua: ' + pasta.getName());
  }
  return pasta;
}

/* ——— Registro das entregas ——— */

function ler_(id) {
  var texto = PropertiesService.getScriptProperties().getProperty(PREFIXO + id);
  return texto ? JSON.parse(texto) : null;
}

function gravar_(entrega) {
  PropertiesService.getScriptProperties().setProperty(PREFIXO + entrega.id, JSON.stringify(entrega));
}

function todas_() {
  var props = PropertiesService.getScriptProperties().getProperties();
  return Object.keys(props)
    .filter(function (k) { return k.indexOf(PREFIXO) === 0; })
    .map(function (k) { return JSON.parse(props[k]); });
}

/* ——— Ações ——— */

/** Libera uma entrega por "dias" (1 a 15). Renovar não adia a exclusão, que conta da primeira liberação. */
function liberar(id, dias, agora) {
  agora = agora || Date.now();
  if (Math.floor(dias) !== dias || dias < 1 || dias > MAX_DIAS_DOWNLOAD) {
    throw new Error('O prazo de download vai de 1 a ' + MAX_DIAS_DOWNLOAD + ' dias.');
  }
  var pasta = pastaSegura_(id);
  recusarComPrivada_(pasta);
  var antiga = ler_(id);
  if (antiga && antiga.status === 'apagada') throw new Error('Essa entrega já terminou e a pasta foi para a lixeira.');
  var teste = ehTeste_(nomeDaEntrega_(pasta));
  var unidade = teste ? MINUTO_MS : DIA_MS;
  var liberadaEm = antiga ? antiga.liberadaEm : agora;
  var apagarEm = liberadaEm + (teste ? GUARDA_DE_TESTE : DIAS_GUARDA) * unidade;
  if (agora >= apagarEm) throw new Error('O prazo de guarda dessa entrega já acabou.');
  var entrega = {
    id: id, nome: nomeDaEntrega_(pasta), teste: teste, status: 'liberada',
    liberadaEm: liberadaEm, ate: Math.min(agora + dias * unidade, apagarEm), apagarEm: apagarEm,
  };
  // Primeiro registra, depois abre: nunca fica uma pasta aberta sem prazo anotado.
  gravar_(entrega);
  pasta.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  Logger.log('Liberada: %s até %s', entrega.nome, new Date(entrega.ate).toLocaleString('pt-BR'));
  return entrega;
}

/** Permissões "qualquer pessoa com o link" (ou do domínio). As de pessoas convidadas ficam como estão. */
function porLink_(id) {
  var achadas = [];
  var pagina;
  do {
    var r = Drive.Permissions.list(id, { fields: 'nextPageToken, permissions(id, type)', pageSize: 100, pageToken: pagina });
    achadas = achadas.concat((r.permissions || []).filter(function (p) { return p.type === 'anyone' || p.type === 'domain'; }));
    pagina = r.nextPageToken;
  } while (pagina);
  return achadas;
}

var ehPorLink_ = function (p) { return p.type === 'anyone' || p.type === 'domain'; };

/**
 * Tudo o que está na pasta (em qualquer nível) e ainda abre por link. O Drive devolve os arquivos em lotes de 100
 * já com as permissões: uma pasta de centenas de fotos é conferida em poucas consultas, não uma por arquivo.
 */
function abertosDentro_(pastaId) {
  var abertos = [];
  var fila = [pastaId];
  while (fila.length) {
    var dentroDe = fila.shift();
    var pagina;
    do {
      var r = Drive.Files.list({
        q: "'" + dentroDe + "' in parents and trashed = false",
        fields: 'nextPageToken, incompleteSearch, files(id, name, mimeType, permissions(id, type))',
        pageSize: 100, pageToken: pagina,
      });
      // Lista incompleta não prova que está fechado.
      if (r.incompleteSearch) throw new Error('O Drive não devolveu a lista completa da pasta. Tente de novo.');
      (r.files || []).forEach(function (a) {
        if (a.mimeType === TIPO_PASTA) fila.push(a.id);
        // Sem as permissões no lote, pergunta pelo arquivo: na dúvida, nunca conta como fechado.
        var links = a.permissions ? a.permissions.filter(ehPorLink_) : porLink_(a.id);
        if (links.length) abertos.push({ id: a.id, nome: a.name, links: links });
      });
      pagina = r.nextPageToken;
    } while (pagina);
  }
  return abertos;
}

/** Retira o acesso por link da pasta e de tudo que está nela (um arquivo pode ter sido compartilhado sozinho). */
function fechar_(pasta) {
  var id = pasta.getId();
  var nome = pasta.getName();
  var recusas = {};
  var comeco = Date.now();
  // Tempos de cada etapa, para saber onde o fechamento demora (aparecem em verSituacao).
  var passos = [];
  var anotar = function (etapa) {
    passos.push(((Date.now() - comeco) / 1000).toFixed(1) + 's ' + etapa);
    Logger.log(passos[passos.length - 1]);
  };
  var tirar = function (item) {
    item.links.forEach(function (p) {
      // O DriveApp.setSharing(PRIVATE) foi recusado pelo Google no teste real; por isso o serviço avançado.
      try { Drive.Permissions.remove(item.id, p.id); } catch (erro) { recusas[item.id] = erro.message; }
    });
  };
  var comoEsta = function () {
    var links = porLink_(id);
    var abertos = (links.length ? [{ id: id, nome: nome, links: links }] : []).concat(abertosDentro_(id));
    anotar('conferido: ' + abertos.length + ' aberto(s)');
    return abertos;
  };
  var falhar = function (abertos) {
    var nomes = abertos.slice(0, 10).map(function (a) { return a.nome + (recusas[a.id] ? ' (' + recusas[a.id] + ')' : ''); });
    if (abertos.length > nomes.length) nomes.push('e mais ' + (abertos.length - nomes.length));
    throw new Error('O acesso continua aberto: ' + nomes.join(', '));
  };
  // A pasta vem primeiro: o que os arquivos herdavam dela sai junto.
  tirar({ id: id, links: porLink_(id) });
  anotar('acesso da pasta retirado');
  // Vale o que o Drive mostra depois, não a resposta do pedido. O Google repassa a retirada aos arquivos aos poucos
  // (visto no teste real com 300 fotos): enquanto o número de abertos cai, só espera. Mexe arquivo por arquivo quando
  // ele para de cair, ou quando a espera passa do limite (o site não espera a resposta por muito tempo).
  var abertos = comoEsta();
  var paradas = 0;
  var insistencias = 0;
  while (abertos.length) {
    Utilities.sleep(3000);
    var antes = abertos.length;
    abertos = comoEsta();
    if (!abertos.length) break;
    paradas = abertos.length < antes ? 0 : paradas + 1;
    if (paradas < PARADAS_ANTES_DE_INSISTIR && Date.now() - comeco < ESPERA_PELO_GOOGLE_MS) continue;
    if (insistencias++ >= MAX_INSISTENCIAS) falhar(abertos);
    for (var i = 0; i < abertos.length; i++) {
      // O Google interrompe um programa depois de 6 minutos: para antes, avisando. A rotina seguinte continua.
      if (Date.now() - comeco > LIMITE_AO_FECHAR_MS) falhar(abertos.slice(i));
      tirar(abertos[i]);
    }
    anotar('retirados um a um: ' + abertos.length);
    abertos = comoEsta();
  }
  return passos;
}

/** Roda sozinha de hora em hora: fecha o que venceu e apaga o que passou da guarda. */
function rotina(agora) {
  // O gatilho do Google chama a função com um objeto de evento; só um número vale como relógio.
  agora = typeof agora === 'number' ? agora : Date.now();
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  var falhas = [];
  var feito = [];
  try {
    todas_().forEach(function (e) {
      if (e.status === 'apagada') return;
      var venceu = agora >= e.ate;
      var passouDaGuarda = agora >= e.apagarEm;
      if (!venceu && !passouDaGuarda) return;
      // Já fechada e ainda dentro dos 90 dias: nada a fazer.
      if (e.status === 'encerrada' && !passouDaGuarda) return;
      try {
        // Pasta já fechada que você mesmo mandou para a lixeira: só anota, sem avisar falha de hora em hora.
        if (e.status === 'encerrada' && DriveApp.getFolderById(e.id).isTrashed()) {
          e.status = 'apagada';
          gravar_(e);
          feito.push('já estava na lixeira: ' + e.nome);
          return;
        }
        var pasta = pastaSegura_(e.id);
        var fechouAgora = false;
        if (e.status === 'liberada') {
          fechouAgora = true;
          e.fechamento = fechar_(pasta);
          e.status = 'encerrada';
          e.encerradaEm = agora;
          gravar_(e);
          feito.push('acesso retirado: ' + e.nome);
        }
        if (!passouDaGuarda) return;
        var modo = modoApagar_();
        // O relógio de teste só vale enquanto a pasta continuar se chamando "ZZ ...".
        if (e.teste !== ehTeste_(nomeDaEntrega_(pasta))) throw new Error('A pasta mudou de nome (teste/real): ' + nomeDaEntrega_(pasta));
        if (modo !== 'sim' && !(modo === 'teste' && e.teste)) {
          feito.push('iria para a lixeira (regra desligada): ' + e.nome);
          return;
        }
        // Confere de novo o acesso: nada vai para a lixeira ainda aberto por link (alguém pode ter compartilhado outra vez).
        if (!fechouAgora) fechar_(pasta);
        Drive.Files.update({ trashed: true }, e.id); // lixeira: dá para restaurar por 30 dias
        e.status = 'apagada';
        e.apagadaEm = agora;
        gravar_(e);
        feito.push('movida para a lixeira: ' + e.nome);
      } catch (erro) {
        falhas.push(e.nome + ': ' + erro.message);
      }
    });
  } finally {
    trava.releaseLock();
  }
  feito.forEach(function (linha) { Logger.log(linha); });
  // Lançar o erro faz o Google avisar por e-mail que a rotina falhou.
  if (falhas.length) throw new Error('Falhou em ' + falhas.length + ' entrega(s): ' + falhas.join(' | '));
  return feito;
}

/* ——— Ligação com o site ———
 * O site pede por aqui: listar, criar pasta, conferir, liberar e encerrar. NÃO existe pedido de apagar:
 * a exclusão é feita só pela rotina, nunca a partir de fora.
 */

/** Fotos .jpg e ZIPs da pasta e das subpastas do primeiro nível (cada subpasta vira uma "sala"). */
function arquivosDaPasta_(pasta) {
  var lista = [];
  var juntar = function (de, sala) {
    var arquivos = de.getFiles();
    while (arquivos.hasNext()) {
      var a = arquivos.next();
      var nome = a.getName();
      var tipo = /\.jpe?g$/i.test(nome) ? 'foto' : /\.zip$/i.test(nome) ? 'zip' : '';
      if (tipo) lista.push({ id: a.getId(), nome: nome, tamanho: a.getSize(), tipo: tipo, sala: sala });
    }
  };
  juntar(pasta, '');
  var subpastas = pasta.getFolders();
  while (subpastas.hasNext()) {
    var sub = subpastas.next();
    juntar(sub, sub.getName());
  }
  return lista.sort(function (x, y) { return (x.sala + '/' + x.nome).localeCompare(y.sala + '/' + y.nome, 'pt-BR', { numeric: true }); });
}

/** Uma linha por cliente: o nome é o dele; o código é o da pasta que vai para o cliente. */
function listarPastas() {
  var pastas = DriveApp.getFolderById(RAIZ_ID).getFolders();
  var lista = [];
  while (pastas.hasNext()) {
    var p = pastas.next();
    if (p.isTrashed()) continue;
    var entrega = subpasta_(p, NOME_ENTREGA);
    // Modelo novo com a "Entrega" removida: não sobra nada que possa ir para o cliente.
    if (!entrega && subpasta_(p, NOME_PRIVADA)) continue;
    var alvo = entrega || p;
    var registro = ler_(alvo.getId());
    lista.push({ id: alvo.getId(), nome: p.getName(), status: registro ? registro.status : null });
  }
  return lista.sort(function (x, y) { return y.nome.localeCompare(x.nome, 'pt-BR', { numeric: true }); });
}

/**
 * Cria a pasta do cliente com "Entrega" e "Arquivos do Mac". Repetir o pedido devolve a mesma.
 * Cliente que volta, com a pasta anterior já usada numa entrega, ganha "Nome (2)".
 */
function criarPasta(nome) {
  nome = String(nome || '').replace(/[\\/\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (nome.length < 2) throw new Error('Informe o nome do cliente.');
  var raiz = DriveApp.getFolderById(RAIZ_ID);
  var existentes = {};
  var pastas = raiz.getFolders();
  while (pastas.hasNext()) {
    var p = pastas.next();
    if (!p.isTrashed()) existentes[p.getName().toLowerCase()] = p;
  }
  for (var n = 1; n <= 50; n++) {
    var tentativa = n === 1 ? nome : nome + ' (' + n + ')';
    var achada = existentes[tentativa.toLowerCase()];
    if (!achada) {
      var nova = raiz.createFolder(tentativa);
      var dentro = nova.createFolder(NOME_ENTREGA);
      nova.createFolder(NOME_PRIVADA);
      return { id: dentro.getId(), nome: tentativa, criada: true };
    }
    var entrega = subpasta_(achada, NOME_ENTREGA);
    var alvo = entrega || achada;
    // Pasta que já existe fica exatamente como está.
    if (!ler_(alvo.getId())) return { id: alvo.getId(), nome: achada.getName(), criada: false };
  }
  throw new Error('Já existem pastas demais com o nome ' + nome + '.');
}

function conferirPasta(id) {
  var pasta = pastaSegura_(id);
  // Entrega já ligada pelo modelo antigo continua podendo ser relida; a parte privada, nunca.
  recusarComPrivada_(pasta);
  return { id: id, nome: nomeDaEntrega_(pasta), arquivos: arquivosDaPasta_(pasta) };
}

/** Fecha o acesso antes do prazo (a exclusão continua marcada para a mesma data). */
function encerrar(id, agora) {
  agora = agora || Date.now();
  var entrega = ler_(id);
  if (!entrega) throw new Error('Essa entrega não foi liberada por aqui.');
  if (entrega.status !== 'liberada') return entrega;
  entrega.fechamento = fechar_(pastaSegura_(id));
  entrega.status = 'encerrada';
  entrega.ate = Math.min(entrega.ate, agora);
  entrega.encerradaEm = agora;
  gravar_(entrega);
  return entrega;
}

function comTrava_(fn) {
  var trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try { return fn(); } finally { trava.releaseLock(); }
}

/** A senha de ligação fica nas propriedades do script (CHAVE) e na configuração do site; nunca no código. */
function conferirChave_(recebida) {
  var certa = PropertiesService.getScriptProperties().getProperty('CHAVE') || '';
  if (certa.length < 32) throw new Error('A ligação com o site ainda não foi configurada.');
  var resumo = function (t) { return String(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t))); };
  if (resumo(recebida || '') !== resumo(certa)) throw new Error('Pedido recusado.');
}

function atender_(pedido) {
  conferirChave_(pedido.chave);
  if (pedido.acao === 'pastas') return listarPastas();
  if (pedido.acao === 'criar_pasta') return comTrava_(function () { return criarPasta(pedido.nome); });
  if (pedido.acao === 'conferir') return conferirPasta(String(pedido.pasta || ''));
  if (pedido.acao === 'liberar') return comTrava_(function () { return liberar(String(pedido.pasta || ''), pedido.dias); });
  if (pedido.acao === 'encerrar') return comTrava_(function () { return encerrar(String(pedido.pasta || '')); });
  throw new Error('Pedido desconhecido.');
}

function doPost(e) {
  var resposta;
  try {
    resposta = { ok: true, dados: atender_(JSON.parse(e.postData.contents)) };
  } catch (erro) {
    resposta = { ok: false, erro: erro.message };
  }
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

/* ——— Para rodar pelo editor ——— */

/** Liga a regra dos 90 dias: a pasta vai para a lixeira (nunca é apagada de vez por este programa). */
function ligarLixeira() {
  PropertiesService.getScriptProperties().setProperty('APAGAR', 'sim');
  Logger.log('Regra dos 90 dias ligada: as pastas vencidas vão para a lixeira.');
}

function instalarRotina() {
  ScriptApp.getProjectTriggers().forEach(function (g) {
    if (g.getHandlerFunction() === 'rotina') ScriptApp.deleteTrigger(g);
  });
  ScriptApp.newTrigger('rotina').timeBased().everyHours(1).create();
  Logger.log('Rotina instalada: roda de hora em hora.');
}

function verSituacao() {
  Logger.log('Mover para a lixeira aos 90 dias: %s', modoApagar_());
  var lista = todas_();
  if (!lista.length) Logger.log('Nenhuma entrega registrada.');
  lista.forEach(function (e) {
    Logger.log('%s · %s · download até %s · apagar em %s', e.nome, e.status,
      new Date(e.ate).toLocaleString('pt-BR'), new Date(e.apagarEm).toLocaleString('pt-BR'));
    if (e.fechamento) Logger.log('  fechamento: %s', e.fechamento.join(' | '));
  });
}
