/**
 * Mac Frois · Entregas — automação das pastas de entrega no Google Drive (Google Apps Script).
 *
 * Cada cliente tem uma pasta em "Mac Frois - Entregas" com duas dentro: "Entrega" (só ela é compartilhada) e
 * "Escolha" (nunca é compartilhada nem apagada por este programa). Pasta antiga, sem "Entrega", vale inteira.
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
var NOME_PRIVADA = 'Escolha'; // todas as fotos do ensaio: só do Mac, sem exclusão automática
var NOME_TRATAMENTO = 'Tratamento'; // originais escolhidos que o Mac vai finalizar: só dele, sem exclusão automática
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

/** Nunca compartilha a pasta do cliente inteira, nem uma entrega que tenha uma parte privada dentro dela. */
function recusarComPrivada_(pasta) {
  if (subpasta_(pasta, NOME_ENTREGA)) {
    throw new Error('Escolha de novo a pasta no painel: a entrega é a subpasta "' + NOME_ENTREGA + '".');
  }
  [NOME_PRIVADA, NOME_TRATAMENTO].forEach(function (nome) {
    if (subpasta_(pasta, nome)) {
      throw new Error('A pasta "' + nome + '" não pode ficar dentro da entrega: tudo o que está ali vai para o cliente. Mova para a pasta do cliente.');
    }
  });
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

/* ——— Cópias de exibição ——— */

var MAX_MINIATURAS = 6;

function comPermissao_(opcoes) {
  opcoes = opcoes || {};
  opcoes.headers = opcoes.headers || {};
  opcoes.headers.Authorization = 'Bearer ' + ScriptApp.getOAuthToken();
  opcoes.muteHttpExceptions = true;
  return opcoes;
}

function buscar_(url, opcoes) {
  return UrlFetchApp.fetch(url, comPermissao_(opcoes));
}

/** Todos os itens de uma pasta, em lotes grandes: centenas de fotos saem em uma ou duas consultas. */
function filhos_(id) {
  var lista = [];
  var pagina;
  do {
    var r = Drive.Files.list({
      q: "'" + id + "' in parents and trashed = false",
      fields: 'nextPageToken, incompleteSearch, files(id, name, mimeType, size)',
      pageSize: 1000, pageToken: pagina,
    });
    if (r.incompleteSearch) throw new Error('O Drive não devolveu a lista completa da pasta. Tente de novo.');
    lista = lista.concat(r.files || []);
    pagina = r.nextPageToken;
  } while (pagina);
  return lista;
}

/** Arquivos da pasta e das subpastas do primeiro nível, em ordem de nome. */
function arquivosDeDois_(pasta) {
  var lista = [];
  var juntar = function (id, sala) {
    var itens = filhos_(id);
    itens.forEach(function (a) {
      if (a.mimeType !== TIPO_PASTA) lista.push({ id: a.id, nome: a.name, tamanho: Number(a.size || 0), sala: sala });
    });
    return itens;
  };
  juntar(pasta.getId(), '').forEach(function (a) { if (a.mimeType === TIPO_PASTA) juntar(a.id, a.name); });
  return lista.sort(function (x, y) { return (x.sala + '/' + x.nome).localeCompare(y.sala + '/' + y.nome, 'pt-BR', { numeric: true }); });
}

/**
 * As cópias leves de cada foto, feitas pelo próprio Google Drive. O original não é tocado.
 * Cada foto é conferida sozinha (está nesta pasta ou numa subpasta dela), sem reler a pasta inteira a cada pedido.
 */
function copias_(raizId, ids, ladoGrande) {
  if (!ids || !ids.length || ids.length > MAX_MINIATURAS) throw new Error('Peça de 1 a ' + MAX_MINIATURAS + ' fotos por vez.');
  var salas = {};
  var daqui = function (pai) {
    if (pai === raizId) return true;
    if (!pai) return false;
    if (salas[pai] === undefined) {
      var s = Drive.Files.get(pai, { fields: 'parents, trashed' });
      salas[pai] = !s.trashed && !!s.parents && s.parents[0] === raizId;
    }
    return salas[pai];
  };
  // Primeiro confere todas; só depois busca as cópias, todas ao mesmo tempo (uma a uma era o que mais demorava).
  var fotos = ids.map(function (id) {
    var a = Drive.Files.get(String(id), { fields: 'name, parents, thumbnailLink, trashed' });
    if (a.trashed || !a.parents || !daqui(a.parents[0]) || !/\.jpe?g$/i.test(a.name)) throw new Error('Essa foto não está na pasta pedida.');
    if (!a.thumbnailLink) throw new Error('O Google ainda está preparando a foto ' + a.name + '. Tente de novo em instantes.');
    return { id: id, nome: a.name, base: a.thumbnailLink.replace(/=s\d+[^=\/]*$/, '') };
  });
  var pedidos = [];
  fotos.forEach(function (f) {
    [ladoGrande, 640].forEach(function (lado) { pedidos.push(comPermissao_({ url: f.base + '=s' + lado })); });
  });
  var respostas = UrlFetchApp.fetchAll(pedidos);
  var conteudo = respostas.map(function (r, i) {
    // Uma que falhou no meio das outras ganha mais uma chance, sozinha.
    if (r.getResponseCode() !== 200) r = buscar_(pedidos[i].url);
    if (r.getResponseCode() !== 200) throw new Error('Não consegui a cópia de ' + fotos[Math.floor(i / 2)].nome + ' (' + r.getResponseCode() + ').');
    return Utilities.base64Encode(r.getContent());
  });
  return fotos.map(function (f, i) { return { id: f.id, nome: f.nome, grande: conteudo[2 * i], mini: conteudo[2 * i + 1] }; });
}

/** Cópias das fotos finais, para a entrega. */
function miniaturas(pastaId, ids) {
  recusarComPrivada_(pastaSegura_(pastaId));
  return copias_(pastaId, ids, 2048);
}

/* ——— Escolha e Tratamento ———
 * Pastas só do Mac. Nada aqui compartilha ou apaga: a "Escolha" é apenas lida. O "Tratamento" ganha cópias e, só
 * quando o Mac pede, as fotos dele passam para a "Entrega".
 */

var TEMPO_DE_SEPARAR_MS = 25 * 1000;
var MAX_ESCOLHIDAS = 800;

/** A "Escolha" do cliente dono desta entrega. O site sempre identifica o cliente pelo código da "Entrega". */
function escolhaDe_(entregaId) {
  var pasta = pastaSegura_(entregaId);
  var dona = pastaDoCliente_(pasta);
  var escolha = dona.getId() === pasta.getId() ? null : subpasta_(dona, NOME_PRIVADA);
  if (!escolha) throw new Error('A pasta de ' + dona.getName() + ' não tem a subpasta "' + NOME_PRIVADA + '".');
  return { dona: dona, escolha: escolha };
}

function fotosDe_(pasta) {
  return arquivosDeDois_(pasta).filter(function (a) { return /\.jpe?g$/i.test(a.nome); });
}

function listarEscolha(entregaId) {
  var c = escolhaDe_(entregaId);
  return {
    nome: c.dona.getName(),
    fotos: fotosDe_(c.escolha).map(function (a) { return { id: a.id, nome: a.nome, tamanho: a.tamanho }; }),
  };
}

/** Cópias para a galeria de seleção: menores que as da entrega, para o cliente nunca receber o original antes da hora. */
function miniaturasDaEscolha(entregaId, ids) {
  return copias_(escolhaDe_(entregaId).escolha.getId(), ids, 1600);
}

/**
 * Copia da "Escolha" para o "Tratamento" os originais das fotos escolhidas. A "Escolha" continua completa.
 * O que já está no "Tratamento" com o mesmo nome nunca é sobrescrito: repetir o pedido só completa o que falta.
 */
function separar(entregaId, nomes) {
  var comeco = Date.now();
  if (!nomes || !nomes.length) throw new Error('Nenhuma foto escolhida para separar.');
  if (nomes.length > MAX_ESCOLHIDAS) throw new Error('Passou de ' + MAX_ESCOLHIDAS + ' fotos de uma vez.');
  var c = escolhaDe_(entregaId);
  var minusculo = function (t) { return String(t).toLowerCase(); };
  var semFim = function (t) { return minusculo(t).replace(/\.[a-z0-9]{2,5}$/, ''); };
  var porNome = Object.create(null);
  var porBase = Object.create(null);
  fotosDe_(c.escolha).forEach(function (a) {
    (porNome[minusculo(a.nome)] = porNome[minusculo(a.nome)] || []).push(a);
    (porBase[semFim(a.nome)] = porBase[semFim(a.nome)] || []).push(a);
  });
  var tratamento = subpasta_(c.dona, NOME_TRATAMENTO) || c.dona.createFolder(NOME_TRATAMENTO);
  var la = Object.create(null);
  arquivosDeDois_(tratamento).forEach(function (a) { la[minusculo(a.nome)] = true; });
  // O que já passou para a "Entrega" também está feito: separar de novo não traz o original de volta.
  var entregues = Object.create(null);
  arquivosDeDois_(pastaSegura_(entregaId)).forEach(function (a) { entregues[minusculo(a.nome)] = true; });
  var r = { copiadas: 0, jaEstavam: 0, jaNaEntrega: 0, naoAchadas: [], repetidas: [], restam: 0 };
  var vistos = Object.create(null);
  nomes.forEach(function (pedido) {
    pedido = String(pedido);
    if (vistos[minusculo(pedido)]) return;
    vistos[minusculo(pedido)] = true;
    // Nome exato primeiro; sem ele, o mesmo nome com outra terminação (.jpg e .jpeg).
    var achadas = porNome[minusculo(pedido)] || porBase[semFim(pedido)] || [];
    if (!achadas.length) { r.naoAchadas.push(pedido); return; }
    // Duas fotos com o mesmo nome: não dá para saber qual é a escolhida, então nenhuma é copiada.
    if (achadas.length > 1) { r.repetidas.push(pedido); return; }
    var foto = achadas[0];
    if (la[minusculo(foto.nome)]) { r.jaEstavam++; return; }
    if (entregues[minusculo(foto.nome)]) { r.jaNaEntrega++; return; }
    if (r.copiadas && Date.now() - comeco > TEMPO_DE_SEPARAR_MS) { r.restam++; return; }
    DriveApp.getFileById(foto.id).makeCopy(foto.nome, tratamento);
    la[minusculo(foto.nome)] = true;
    r.copiadas++;
  });
  return r;
}

/* ——— Do Tratamento para a Entrega ——— */

/** A "Entrega" e o "Tratamento" do mesmo cliente, com o que há em cada um. */
function tratamentoDe_(entregaId) {
  var entrega = pastaSegura_(entregaId);
  recusarComPrivada_(entrega);
  var dona = pastaDoCliente_(entrega);
  var tratamento = dona.getId() === entrega.getId() ? null : subpasta_(dona, NOME_TRATAMENTO);
  if (!tratamento) throw new Error('A pasta de ' + dona.getName() + ' não tem a subpasta "' + NOME_TRATAMENTO + '".');
  var noTratamento = arquivosDeDois_(tratamento);
  var naEntrega = arquivosDeDois_(entrega);
  var ehFoto = function (a) { return /\.jpe?g$/i.test(a.nome); };
  return {
    dona: dona, entrega: entrega,
    fotos: noTratamento.filter(ehFoto),
    outros: noTratamento.filter(function (a) { return !ehFoto(a); }).map(function (a) { return a.nome; }),
    naEntrega: naEntrega.filter(ehFoto),
  };
}

/** O que há para passar. Só leitura. */
function verTratamento(entregaId) {
  var t = tratamentoDe_(entregaId);
  return { nome: t.dona.getName(), fotos: t.fotos.length, outros: t.outros.length, naEntrega: t.naEntrega.length };
}

/**
 * Passa as fotos .jpg do "Tratamento" para a "Entrega", soltas. É o MESMO arquivo mudando de pasta: nada é copiado,
 * recomprimido nem apagado, e a "Escolha" não é tocada. O que for repetido, ou não for .jpg, fica onde está.
 * Nunca mexe numa entrega que está no ar: o que entra na "Entrega" aberta o cliente veria na hora.
 */
function mover(entregaId) {
  var comeco = Date.now();
  var t = tratamentoDe_(entregaId);
  var registro = ler_(entregaId);
  if (registro && registro.status === 'liberada') throw new Error('A entrega está no ar. Encerre antes de mover fotos para ela.');
  if (registro && registro.status === 'apagada') throw new Error('Essa entrega já terminou e a pasta foi para a lixeira.');
  // Alguém pode ter compartilhado a pasta à mão.
  if (porLink_(entregaId).length) throw new Error('A pasta "' + NOME_ENTREGA + '" está compartilhada por link. Retire o link no Drive antes de mover.');
  if (!t.fotos.length && !t.outros.length) return { movidas: 0, jaNaEntrega: [], repetidas: [], outros: [], restam: 0 };
  var minusculo = function (n) { return String(n).toLowerCase(); };
  var la = Object.create(null);
  t.naEntrega.forEach(function (a) { la[minusculo(a.nome)] = true; });
  var quantas = Object.create(null);
  t.fotos.forEach(function (a) { quantas[minusculo(a.nome)] = (quantas[minusculo(a.nome)] || 0) + 1; });
  var r = { movidas: 0, jaNaEntrega: [], repetidas: [], outros: t.outros, restam: 0 };
  t.fotos.forEach(function (a) {
    var nome = minusculo(a.nome);
    // Mesmo nome já na "Entrega", ou duas com o mesmo nome: quem decide qual vale é o Mac.
    if (la[nome]) { r.jaNaEntrega.push(a.nome); return; }
    if (quantas[nome] > 1) { r.repetidas.push(a.nome); return; }
    if (r.movidas && Date.now() - comeco > TEMPO_DE_SEPARAR_MS) { r.restam++; return; }
    DriveApp.getFileById(a.id).moveTo(t.entrega);
    r.movidas++;
  });
  return r;
}

/* ——— ZIP com todas as fotos ———
 * O Google não deixa montar um ZIP grande de uma vez. Aqui ele é escrito aos pedaços direto no Drive (envio
 * retomável), sem recomprimir nada: cada pedido do site avança um tanto e o seguinte continua de onde parou.
 */

var GRANULO = 256 * 1024; // o Drive exige múltiplos de 256 KB em todos os pedaços do envio, menos no último
var PEDACO = 32 * GRANULO; // 8 MB: o maior pedaço que sobe de uma vez
var PEDACO_DO_CRC = 32 * 1024 * 1024; // quanto de uma foto é lido por vez para calcular o CRC
var TEMPO_DO_ZIP_MS = 25 * 1000;
var MAX_ZIP = 4e9;
var PREFIXO_ZIP = 'zip:';
var MARCA_ZIP = 'zipAutomatico';

var TABELA_CRC_ = (function () {
  var t = [];
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

/** CRC32 sobre um texto em que cada caractere é um byte (latin1). "c" é o estado: comece em 0xffffffff. */
function crcAtualiza_(c, texto) {
  for (var i = 0; i < texto.length; i++) c = TABELA_CRC_[(c ^ texto.charCodeAt(i)) & 0xff] ^ (c >>> 8);
  return c >>> 0;
}

/** Um trecho do arquivo no Drive (inclusive nas duas pontas). Fica no Drive: nada passa por lista de bytes. */
function trechoDoArquivo_(id, de, ate) {
  return buscar_('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media', { headers: { Range: 'bytes=' + de + '-' + ate } });
}

function crc32_(bytes) {
  var c = 0xffffffff;
  for (var i = 0; i < bytes.length; i++) c = TABELA_CRC_[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Os bytes do Google vão de -128 a 127. */
function sinal_(b) { return b > 127 ? b - 256 : b; }
function num_(lista, valor, tamanho) {
  for (var i = 0; i < tamanho; i++) { lista.push(sinal_(valor % 256)); valor = Math.floor(valor / 256); }
}
function juntar_(lista, outra) { for (var i = 0; i < outra.length; i++) lista.push(outra[i]); }

/** Cabeçalho de cada foto: sem compressão (JPEG já é comprimido) e com o nome em UTF-8. */
function cabecalho_(f, crc, data) {
  var h = [];
  num_(h, 0x04034b50, 4); num_(h, 20, 2); num_(h, 0x0800, 2); num_(h, 0, 2); num_(h, data.hora, 2); num_(h, data.dia, 2);
  num_(h, crc, 4); num_(h, f.tamanho, 4); num_(h, f.tamanho, 4); num_(h, f.bytesNome.length, 2); num_(h, 0, 2);
  juntar_(h, f.bytesNome);
  return h;
}

/** O índice que fica no fim do ZIP. */
function indice_(lista, crcs, data, inicio) {
  var fim = [];
  lista.forEach(function (f, i) {
    num_(fim, 0x02014b50, 4); num_(fim, 20, 2); num_(fim, 20, 2); num_(fim, 0x0800, 2); num_(fim, 0, 2);
    num_(fim, data.hora, 2); num_(fim, data.dia, 2); num_(fim, crcs[i], 4); num_(fim, f.tamanho, 4); num_(fim, f.tamanho, 4);
    num_(fim, f.bytesNome.length, 2); num_(fim, 0, 2); num_(fim, 0, 2); num_(fim, 0, 2); num_(fim, 0, 2); num_(fim, 0, 4);
    num_(fim, f.posicao, 4);
    juntar_(fim, f.bytesNome);
  });
  var tamanhoDoIndice = fim.length;
  num_(fim, 0x06054b50, 4); num_(fim, 0, 2); num_(fim, 0, 2); num_(fim, lista.length, 2); num_(fim, lista.length, 2);
  num_(fim, tamanhoDoIndice, 4); num_(fim, inicio, 4); num_(fim, 0, 2);
  return fim;
}

function planoDoZip_(fotos) {
  var posicao = 0, indice = 0;
  var lista = fotos.map(function (a) {
    var nome = (a.sala ? a.sala + '/' : '') + a.nome;
    var f = { id: a.id, nome: nome, tamanho: a.tamanho, bytesNome: Utilities.newBlob(nome).getBytes(), posicao: posicao };
    posicao += 30 + f.bytesNome.length + f.tamanho;
    indice += 46 + f.bytesNome.length;
    return f;
  });
  return { lista: lista, inicioDoIndice: posicao, total: posicao + indice + 22 };
}

function assinatura_(fotos) {
  var texto = fotos.map(function (a) { return a.id + ':' + a.tamanho + ':' + a.sala + '/' + a.nome; }).join('|');
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto));
}

/** Os ZIPs que este programa fez nesta pasta (os que você colocar à mão não entram). */
function zipsFeitos_(pastaId) {
  var r = Drive.Files.list({
    q: "'" + pastaId + "' in parents and trashed = false and appProperties has { key='" + MARCA_ZIP + "' and value='sim' }",
    fields: 'files(id, name, size, appProperties)', pageSize: 100,
  });
  return r.files || [];
}

function abrirEnvio_(pastaId, nome, total, assinatura) {
  var propriedades = { assinatura: assinatura };
  propriedades[MARCA_ZIP] = 'sim';
  var r = buscar_('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'post', contentType: 'application/json; charset=UTF-8',
    headers: { 'X-Upload-Content-Type': 'application/zip', 'X-Upload-Content-Length': String(total) },
    payload: JSON.stringify({ name: nome, parents: [pastaId], mimeType: 'application/zip', appProperties: propriedades }),
  });
  var h = r.getHeaders();
  var sessao = h.Location || h.location;
  if (r.getResponseCode() !== 200 || !sessao) throw new Error('O Drive não abriu o envio do ZIP (' + r.getResponseCode() + ').');
  return sessao;
}

/** Quanto do ZIP o Drive já recebeu. */
function recebido_(r, total) {
  var codigo = r.getResponseCode();
  if (codigo === 200 || codigo === 201) return total;
  if (codigo !== 308) return -1;
  var h = r.getHeaders();
  var faixa = String(h.Range || h.range || '');
  var m = faixa.match(/-(\d+)$/);
  return m ? Number(m[1]) + 1 : 0;
}

/** Avança o ZIP da entrega. Devolve { pronto, enviado, total }; o site repete o pedido até ficar pronto. */
function montarZip(pastaId, agora) {
  var comeco = typeof agora === 'number' ? agora : Date.now();
  var pasta = pastaSegura_(pastaId);
  recusarComPrivada_(pasta);
  var registro = ler_(pastaId);
  if (registro && registro.status === 'liberada') throw new Error('Encerre a entrega antes de refazer o ZIP.');
  var fotos = arquivosDaPasta_(pasta).filter(function (a) { return a.tipo === 'foto'; });
  if (!fotos.length) throw new Error('A pasta não tem fotos .jpg.');
  if (fotos.length > 800) throw new Error('São fotos demais para um ZIP só (máximo 800).');
  var plano = planoDoZip_(fotos);
  if (plano.total > MAX_ZIP) throw new Error('As fotos passam de 4 GB: grande demais para um ZIP só.');
  var assinatura = assinatura_(fotos);
  var nome = nomeDaEntrega_(pasta) + ' - fotos em alta.zip';
  var props = PropertiesService.getScriptProperties();
  var chave = PREFIXO_ZIP + pastaId;
  var pronto = function () {
    // ZIPs antigos feitos pelo programa vão para a lixeira; o certo é o que bate com as fotos de agora.
    var feitos = zipsFeitos_(pastaId);
    var certo = feitos.filter(function (z) { return z.appProperties.assinatura === assinatura && Number(z.size) === plano.total; })[0];
    if (!certo) return false;
    feitos.forEach(function (z) { if (z.id !== certo.id) Drive.Files.update({ trashed: true }, z.id); });
    props.deleteProperty(chave);
    return true;
  };
  var resposta = function (enviado, feito) { return { pronto: feito, enviado: enviado, total: plano.total, fotos: fotos.length }; };
  if (pronto()) return resposta(plano.total, true);

  var estado = props.getProperty(chave) ? JSON.parse(props.getProperty(chave)) : null;
  var enviado = 0;
  if (estado && estado.assinatura === assinatura) {
    enviado = recebido_(buscar_(estado.sessao, { method: 'put', headers: { 'Content-Range': 'bytes */' + plano.total }, followRedirects: false }), plano.total);
    // O Drive já tem tudo, mas a busca ainda não mostra o arquivo: espera algumas vezes antes de pensar em refazer.
    if (enviado >= plano.total && (estado.esperas = (estado.esperas || 0) + 1) <= 4) {
      props.setProperty(chave, JSON.stringify(estado));
      return resposta(plano.total, false);
    }
    if (enviado < 0 || enviado >= plano.total) estado = null; // envio vencido (ou o arquivo sumiu): começa outro
  } else estado = null;
  if (!estado) {
    var d = new Date(comeco);
    estado = {
      assinatura: assinatura, sessao: abrirEnvio_(pastaId, nome, plano.total, assinatura), crcs: [],
      data: { hora: (d.getHours() << 11) | (d.getMinutes() << 5), dia: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() },
    };
    enviado = 0;
    props.setProperty(chave, JSON.stringify(estado));
  }

  var parar = false;
  // Um pedaço do ZIP: "carga" é o blob ou a lista de bytes; "tamanho" é quantos bytes do ZIP ele cobre.
  var enviar = function (carga, tamanho) {
    var fim = enviado + tamanho - 1;
    var r = buscar_(estado.sessao, {
      method: 'put', contentType: 'application/zip', payload: carga, followRedirects: false,
      headers: { 'Content-Range': 'bytes ' + enviado + '-' + fim + '/' + plano.total },
    });
    var ate = recebido_(r, plano.total);
    if (ate !== fim + 1) throw new Error('O Drive não confirmou um pedaço do ZIP (' + r.getResponseCode() + '). Toque de novo para continuar.');
    enviado = ate;
    props.setProperty(chave, JSON.stringify(estado));
  };
  // O CRC de cada foto vem do texto do arquivo (latin1: um caractere por byte). Passar a foto por uma lista de
  // bytes, como era antes, custava mais de 10 s por foto de 11 MB; assim, menos de 1 s.
  var crcDe = function (i) {
    if (estado.crcs[i] !== undefined && estado.crcs[i] !== null) return estado.crcs[i];
    var f = plano.lista[i], c = 0xffffffff, lidos = 0;
    while (lidos < f.tamanho) {
      var ate = Math.min(lidos + PEDACO_DO_CRC, f.tamanho);
      var r = trechoDoArquivo_(f.id, lidos, ate - 1);
      if (r.getResponseCode() !== 200 && r.getResponseCode() !== 206) throw new Error('Não consegui ler a foto ' + f.nome + ' (' + r.getResponseCode() + ').');
      var texto = r.getContentText('ISO-8859-1');
      if (texto.length !== ate - lidos) throw new Error('A foto ' + f.nome + ' mudou durante o ZIP. Toque de novo.');
      c = crcAtualiza_(c, texto);
      lidos = ate;
    }
    estado.crcs[i] = (c ^ 0xffffffff) >>> 0;
    return estado.crcs[i];
  };
  // Pedaço que mistura cabeçalhos, pontas de fotos e/ou o índice: é montado em lista de bytes, mas tem só 256 KB.
  var pedacoMisto = function (inicio, tamanho) {
    var fim = inicio + tamanho, lista = [];
    for (var i = 0; i < plano.lista.length; i++) {
      var f = plano.lista[i];
      var cab = 30 + f.bytesNome.length, dados0 = f.posicao + cab, dados1 = dados0 + f.tamanho;
      if (dados1 <= inicio) continue;
      if (f.posicao >= fim) break;
      if (inicio < dados0) {
        var h = cabecalho_(f, crcDe(i), estado.data);
        juntar_(lista, h.slice(Math.max(inicio, f.posicao) - f.posicao, Math.min(fim, dados0) - f.posicao));
      }
      var de = Math.max(inicio, dados0), ate = Math.min(fim, dados1);
      if (de < ate) {
        var r = trechoDoArquivo_(f.id, de - dados0, ate - dados0 - 1);
        var bytes = r.getBlob().getBytes();
        if (bytes.length !== ate - de) throw new Error('A foto ' + f.nome + ' mudou durante o ZIP. Toque de novo.');
        juntar_(lista, bytes);
      }
    }
    if (fim > plano.inicioDoIndice) {
      for (var k = 0; k < plano.lista.length; k++) crcDe(k);
      var cauda = indice_(plano.lista, estado.crcs, estado.data, plano.inicioDoIndice);
      juntar_(lista, cauda.slice(Math.max(inicio, plano.inicioDoIndice) - plano.inicioDoIndice, Math.min(fim, plano.total) - plano.inicioDoIndice));
    }
    if (lista.length !== tamanho) throw new Error('O ZIP saiu com tamanho errado. Toque de novo.');
    return lista;
  };
  // Dentro da foto, o pedaço é o próprio arquivo do Drive (sem passar por lista de bytes), em blocos de até 8 MB.
  var pedacoPuro = function (f, inicio, tamanho) {
    var dados0 = f.posicao + 30 + f.bytesNome.length;
    var r = trechoDoArquivo_(f.id, inicio - dados0, inicio - dados0 + tamanho - 1);
    if (r.getResponseCode() !== 206) throw new Error('O Drive não devolveu o trecho de ' + f.nome + ' (' + r.getResponseCode() + ').');
    return r.getBlob();
  };
  while (enviado < plano.total && !parar) {
    var dentro = null;
    for (var i = 0; i < plano.lista.length; i++) {
      var g = plano.lista[i], d0 = g.posicao + 30 + g.bytesNome.length;
      if (enviado >= d0 && enviado < d0 + g.tamanho) { dentro = { f: g, resta: d0 + g.tamanho - enviado }; break; }
    }
    var blocos = dentro ? Math.min(PEDACO / GRANULO, Math.floor(dentro.resta / GRANULO)) : 0;
    if (blocos >= 1) {
      enviar(pedacoPuro(dentro.f, enviado, blocos * GRANULO), blocos * GRANULO);
    } else {
      var tam = Math.min(GRANULO, plano.total - enviado);
      enviar(pedacoMisto(enviado, tam), tam);
    }
    parar = Date.now() - comeco > TEMPO_DO_ZIP_MS && enviado < plano.total;
  }
  if (enviado < plano.total) return resposta(enviado, false);
  // O Drive pode levar um instante para mostrar o arquivo na busca: o próximo pedido confirma.
  return resposta(enviado, pronto());
}

/** Rode uma vez pelo editor para dar a permissão nova (buscar as cópias e montar o ZIP). */
function autorizar() {
  var r = buscar_('https://www.googleapis.com/drive/v3/files/' + RAIZ_ID + '?fields=name');
  Logger.log('Permissão certa. Pasta: %s (%s)', r.getContentText(), r.getResponseCode());
}

/* ——— Ligação com o site ———
 * O site pede por aqui: listar, criar pasta, ler a "Escolha", separar as escolhidas, conferir, miniaturas, montar o ZIP,
 * liberar e encerrar. NÃO existe pedido de apagar:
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
    if (!entrega && (subpasta_(p, NOME_PRIVADA) || subpasta_(p, NOME_TRATAMENTO))) continue;
    var alvo = entrega || p;
    var registro = ler_(alvo.getId());
    lista.push({ id: alvo.getId(), nome: p.getName(), status: registro ? registro.status : null, subpasta: !!entrega });
  }
  return lista.sort(function (x, y) { return y.nome.localeCompare(x.nome, 'pt-BR', { numeric: true }); });
}

/**
 * Cria a pasta do cliente com "Escolha", "Tratamento" e "Entrega". Repetir o pedido devolve a mesma.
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
      nova.createFolder(NOME_TRATAMENTO);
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
  if (pedido.acao === 'escolha_listar') return listarEscolha(String(pedido.pasta || ''));
  if (pedido.acao === 'escolha_miniaturas') return miniaturasDaEscolha(String(pedido.pasta || ''), pedido.ids);
  if (pedido.acao === 'separar') return comTrava_(function () { return separar(String(pedido.pasta || ''), pedido.nomes); });
  if (pedido.acao === 'tratamento_ver') return verTratamento(String(pedido.pasta || ''));
  if (pedido.acao === 'mover') return comTrava_(function () { return mover(String(pedido.pasta || '')); });
  if (pedido.acao === 'miniaturas') return miniaturas(String(pedido.pasta || ''), pedido.ids);
  if (pedido.acao === 'zip') return comTrava_(function () { return montarZip(String(pedido.pasta || '')); });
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
