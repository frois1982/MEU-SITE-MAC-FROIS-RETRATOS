/* Aviso de cookies e medição (Pixel da Meta) das páginas de venda.
 *
 * Como usar numa página:
 *   <script src="/medicao/consentimento.js" data-curso="rqv" defer></script>
 * Sem data-curso a página não mede nada: só permite rever a escolha.
 * Um link ou botão com o atributo data-cookies abre o aviso de novo.
 *
 * Regras: nada da Meta é carregado antes do "Aceitar". Fora do endereço
 * oficial (prévia ou computador) nada é enviado: os eventos são só simulados.
 * A compra NÃO é medida aqui: quem mede é a Hotmart, para não contar em dobro.
 */
(function () {
  'use strict';

  // Um bloco por curso. O valor tem de ser o mesmo preço escrito na página.
  // Em 03/02/2027 o Retratos que Vendem passa a R$ 297: trocar aqui no mesmo dia.
  var CURSOS = {
    rqv: { nome: 'Retratos que Vendem', valor: 247, pixel: '1651178998366734' },
    iluminacao: { nome: 'Iluminação Profissional', valor: 97, pixel: '1651178998366734' },
    // Página da aula gratuita (lista de espera do Retratos que Vendem). Não é venda: valor 0.
    lista: { nome: 'Lista de espera RQV', valor: 0, pixel: '1651178998366734' }
  };

  var SITE_OFICIAL = ['www.macfrois.com.br', 'macfrois.com.br'];
  var CHAVE = 'frois_cookies';
  var VERSAO = 1; // subir quando o texto do aviso mudar de sentido
  var VALIDADE = 180 * 24 * 60 * 60 * 1000;

  var tag = document.currentScript;
  var id = tag ? tag.getAttribute('data-curso') : null;
  var curso = id && Object.prototype.hasOwnProperty.call(CURSOS, id) ? CURSOS[id] : null;
  var real = SITE_OFICIAL.indexOf(location.hostname) !== -1;
  var escolha = lerEscolha();
  var medindo = false;
  var caixa = null;

  // Registro do que foi (ou seria) enviado, para conferência.
  var registro = (window.medicaoFrois = { modo: real ? 'real' : 'simulado', eventos: [] });

  // Evento de cadastro na lista de espera (só depois do aceite de cookies).
  registro.lead = function () {
    if (!curso || !medindo || escolha !== 'aceito') return;
    enviar('trackSingle', 'Lead', { content_name: curso.nome, content_category: 'lista-de-espera', curso: 'rqv' });
  };

  function lerEscolha() {
    try {
      var d = JSON.parse(localStorage.getItem(CHAVE));
      if (!d || d.v !== VERSAO || Date.now() - d.em > VALIDADE) return null;
      return d.escolha === 'aceito' || d.escolha === 'recusado' ? d.escolha : null;
    } catch (e) {
      return null;
    }
  }

  function guardarEscolha(valor) {
    escolha = valor;
    try {
      localStorage.setItem(CHAVE, JSON.stringify({ v: VERSAO, escolha: valor, em: Date.now() }));
    } catch (e) { /* navegador sem armazenamento: vale só nesta visita */ }
  }

  function dados() {
    return {
      content_name: curso.nome,
      content_category: 'curso',
      content_ids: [id],
      content_type: 'product',
      curso: id,
      value: curso.valor,
      currency: 'BRL'
    };
  }

  function enviar(metodo, nome, params) {
    registro.eventos.push({ metodo: metodo, evento: nome, pixel: curso.pixel, dados: params || null });
    if (real) {
      if (params) window.fbq(metodo, curso.pixel, nome, params);
      else window.fbq(metodo, curso.pixel, nome);
    } else if (window.console) {
      console.log('[medição simulada]', nome, params || '');
    }
  }

  // Código base do Pixel da Meta, carregado só depois do aceite.
  function carregarPixel() {
    if (window.fbq) return;
    var n = (window.fbq = function () {
      if (n.callMethod) n.callMethod.apply(n, arguments);
      else n.queue.push(arguments);
    });
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
  }

  function iniciarMedicao() {
    if (!curso || medindo) return;
    medindo = true;
    if (real) {
      carregarPixel();
      // Desliga a coleta automática de cliques e dados da página.
      window.fbq('set', 'autoConfig', false, curso.pixel);
      window.fbq('init', curso.pixel);
    }
    enviar('trackSingle', 'PageView');
    if (id !== 'lista') enviar('trackSingle', 'ViewContent', dados());
  }

  // Clique em qualquer botão que leva à Hotmart.
  function aoClicar(ev) {
    if (!medindo || escolha !== 'aceito') return;
    if (ev.type === 'auxclick' && ev.button !== 1) return;
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a || !/^https:\/\/(go|pay)\.hotmart\.com\//.test(a.href)) return;
    enviar('trackSingleCustom', 'CliqueComprar', dados());
  }

  function apagarCookiesDaMeta() {
    var partes = location.hostname.split('.');
    var dominios = [''];
    for (var i = 0; i < partes.length - 1; i++) dominios.push('.' + partes.slice(i).join('.'));
    ['_fbp', '_fbc'].forEach(function (nome) {
      dominios.forEach(function (d) {
        document.cookie = nome + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : '');
      });
    });
  }

  function decidir(valor) {
    var jaMedia = medindo;
    guardarEscolha(valor);
    fecharAviso();
    if (valor === 'aceito') {
      iniciarMedicao();
      return;
    }
    if (real && window.fbq) window.fbq('consent', 'revoke');
    apagarCookiesDaMeta();
    // Recarrega para a página voltar sem o código da Meta.
    if (jaMedia) location.reload();
  }

  function fecharAviso() {
    if (caixa && caixa.parentNode) caixa.parentNode.removeChild(caixa);
    caixa = null;
  }

  function abrirAviso(pedidoPeloVisitante) {
    if (caixa) return;
    if (!document.getElementById('cookies-estilo')) {
      var estilo = document.createElement('style');
      estilo.id = 'cookies-estilo';
      estilo.textContent =
        '#cookies-aviso{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;margin:0 auto;max-width:760px;' +
        'overflow:hidden;box-sizing:border-box;padding:18px 20px;background:#001021;color:#fff;' +
        'border:1px solid rgba(255,255,212,.38);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.55);' +
        'font:300 15px/1.55 Jost,"Century Gothic",sans-serif;text-align:left;letter-spacing:0;text-transform:none}' +
        '#cookies-aviso p{margin:0 0 12px;padding:0;color:#fff;font:inherit;max-width:none;text-align:left}' +
        '#cookies-aviso strong{display:block;margin-bottom:4px;color:#ffffd4;font:600 19px/1.3 "EB Garamond",Georgia,serif}' +
        '#cookies-aviso a{color:#ffffd4;text-decoration:underline}' +
        '#cookies-aviso .cookies-botoes{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}' +
        // Os dois botões têm o mesmo destaque, de propósito.
        '#cookies-aviso button{flex:0 1 180px;min-height:44px;padding:10px 18px;cursor:pointer;background:transparent;' +
        'color:#ffffd4;border:1px solid #ffffd4;border-radius:6px;font:600 15px/1.2 Jost,"Century Gothic",sans-serif}' +
        '#cookies-aviso button:hover,#cookies-aviso button:focus-visible{background:#ffffd4;color:#001021;outline:2px solid #fff;outline-offset:2px}' +
        // Rolagem só em tela baixa (celular deitado), para os botões nunca ficarem fora da tela.
        '@media (max-height:420px) and (min-height:200px){#cookies-aviso{max-height:calc(100vh - 24px);overflow-y:auto}}' +
        '@media (max-width:480px){#cookies-aviso{font-size:14px;padding:14px}#cookies-aviso button{flex:1 1 0}}' +
        // Celular: aviso compacto (texto curto, mesmo sentido), para não cobrir o botão principal da página.
        '#cookies-aviso .cookies-curto{display:none}' +
        '@media (max-width:760px){#cookies-aviso{left:8px;right:8px;bottom:8px;padding:12px 14px;font-size:13px;line-height:1.45}' +
        '#cookies-aviso .cookies-longo{display:none}#cookies-aviso .cookies-curto{display:inline}' +
        '#cookies-aviso strong{display:inline;margin:0 4px 0 0;font-size:16px}#cookies-aviso p{margin:0 0 10px}' +
        '#cookies-aviso button{flex:1 1 0;min-height:40px;padding:8px 12px;font-size:14px}}';
      document.head.appendChild(estilo);
    }
    var estado = '';
    if (pedidoPeloVisitante && escolha) {
      estado = ' Sua escolha atual: ' + (escolha === 'aceito' ? 'aceito' : 'recusado') + '.';
    }
    caixa = document.createElement('div');
    caixa.id = 'cookies-aviso';
    caixa.setAttribute('role', 'dialog');
    caixa.setAttribute('aria-label', 'Aviso de cookies');
    caixa.innerHTML =
      '<p><strong>Cookies de medição</strong>' +
      '<span class="cookies-longo">Se você aceitar, as páginas de venda usam o Pixel da Meta para medir visitas e cliques e para mostrar anúncios meus ' +
      'a quem passou por elas. Isso envia dados do seu navegador à Meta. Se recusar, o site funciona do mesmo jeito. </span>' +
      '<span class="cookies-curto">Se aceitar, uso o Pixel da Meta para medir visitas e mostrar meus anúncios a quem passou por aqui, ' +
      'o que envia dados do seu navegador à Meta. Se recusar, o site funciona igual. </span>' +
      '<a href="/politica-de-privacidade">Política de Privacidade</a>.' + estado + '</p>' +
      '<div class="cookies-botoes"><button type="button" data-escolha="recusado">Recusar</button>' +
      '<button type="button" data-escolha="aceito">Aceitar</button></div>';
    caixa.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button[data-escolha]') : null;
      if (b) decidir(b.getAttribute('data-escolha'));
    });
    document.body.appendChild(caixa);
  }

  function iniciar() {
    document.addEventListener('click', aoClicar, true);
    document.addEventListener('auxclick', aoClicar, true);
    document.addEventListener('click', function (ev) {
      var link = ev.target && ev.target.closest ? ev.target.closest('[data-cookies]') : null;
      if (!link) return;
      ev.preventDefault();
      abrirAviso(true);
    });
    if (!curso) return;
    if (escolha === 'aceito') iniciarMedicao();
    else if (!escolha) abrirAviso(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
