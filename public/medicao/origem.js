/*
 * Origem da compra.
 * Lê a marca do endereço da página de venda (?src=yt-desc) e a coloca nos botões
 * de compra como "sck", o parâmetro da Hotmart para links diretos ao pagamento.
 * Sem marca (ou com marca inválida), o botão fica como está no HTML: sck=site-sem-origem.
 * Não usa cookie e não guarda nada no navegador.
 *
 * Códigos aceitos: letras minúsculas, números e hífen, até 30 caracteres.
 * (A Hotmart reserva o underline e limita a 30 caracteres.)
 */
(function () {
  'use strict';

  var marca = String(new URLSearchParams(location.search).get('src') || '').toLowerCase();
  if (!/^[a-z0-9-]{1,30}$/.test(marca)) return;

  Array.prototype.forEach.call(
    document.querySelectorAll('a[href^="https://pay.hotmart.com/"]'),
    function (a) {
      var u = new URL(a.href);
      u.searchParams.set('sck', marca);
      a.href = u.toString();
    }
  );
})();
