// E-mail ao cliente quando a galeria é liberada (Brevo, remetente contato@macfrois.com.br — o mesmo que o site já usa).

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export const emailConfigurado = () => !!process.env.BREVO_API_KEY;

/** Para onde vão os avisos e as cópias do Mac (dá para trocar com AVISO_EMAIL). */
export const emailEstudio = () => process.env.AVISO_EMAIL || process.env.BREVO_REPLY_TO || 'contato@macfrois.com.br';

export const enviarEmailGaleria = async (dados: {
  para: string; nome: string; titulo: string; link: string; codigo: string; prazo?: string | null; capa?: string | null;
  /** Cópia para o estúdio: o mesmo e-mail do cliente, com o assunto avisando que é a cópia. */
  copia?: boolean;
}) => {
  const chave = process.env.BREVO_API_KEY;
  if (!chave) throw new Error('E-mail não configurado (BREVO_API_KEY).');
  const primeiro = dados.nome.split(' ')[0];
  const prazo = dados.prazo
    ? new Date(`${dados.prazo}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
    : null;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#0a0a0a;font-family:Georgia,'Times New Roman',serif;color:#e8e5e0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
  <tr><td style="text-align:center;font:12px Arial,sans-serif;letter-spacing:4px;color:#d4a54a;text-transform:uppercase">Mac Frois · Estúdio de Retratos</td></tr>
  ${dados.capa ? `<tr><td style="padding:28px 0 0"><img src="${esc(dados.capa)}" width="560" alt="" style="width:100%;max-width:560px;height:auto;display:block;border:0"></td></tr>` : ''}
  <tr><td style="text-align:center;padding:36px 8px 0">
    <h1 style="margin:0;font-weight:normal;font-style:italic;font-size:40px;color:#ffffff">${esc(primeiro)},</h1>
    <p style="margin:18px 0 0;font:16px/1.7 Arial,sans-serif;color:#cfcac2">suas fotos estão prontas. Preparei um espaço só seu para você escolher, com calma, as imagens que vão contar a sua história.</p>
  </td></tr>
  <tr><td align="center" style="padding:34px 0 8px">
    <a href="${esc(dados.link)}" style="display:inline-block;background:#d4a54a;color:#000;text-decoration:none;font:bold 13px Arial,sans-serif;letter-spacing:3px;text-transform:uppercase;padding:18px 36px">Ver minhas fotos</a>
  </td></tr>
  <tr><td style="text-align:center;padding:18px 8px 0;font:14px/1.7 Arial,sans-serif;color:#9a958e">
    Sua senha de acesso, se for pedida:<br>
    <span style="display:inline-block;margin-top:8px;font:bold 24px 'Courier New',monospace;letter-spacing:6px;color:#f0cf86">${esc(dados.codigo)}</span>
    ${prazo ? `<br><br>Prazo para escolher: <strong style="color:#e8e5e0">até ${esc(prazo)}</strong>` : ''}
  </td></tr>
  <tr><td style="text-align:center;padding:40px 8px 0;font:12px/1.7 Arial,sans-serif;color:#6b6660;border-top:1px solid #222">
    <br>${esc(dados.titulo)}<br>Dúvidas? Responda este e-mail ou chame no WhatsApp (48) 99623-1894.<br>Este link é pessoal: não compartilhe.
  </td></tr>
</table></td></tr></table></body></html>`;

  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': chave, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: process.env.BREVO_SENDER_NAME ?? 'Mac Frois', email: process.env.BREVO_SENDER_EMAIL ?? 'contato@macfrois.com.br' },
      replyTo: { email: process.env.BREVO_REPLY_TO ?? 'contato@macfrois.com.br', name: 'Mac Frois' },
      to: [{ email: dados.para, name: dados.copia ? 'Mac Frois' : dados.nome }],
      subject: `${dados.copia ? `[Sua cópia · ${dados.nome}] ` : ''}${primeiro}, suas fotos estão prontas para você escolher`,
      htmlContent: html,
      textContent: `${primeiro}, suas fotos estão prontas.\n\nAcesse: ${dados.link}\nSenha (se for pedida): ${dados.codigo}${prazo ? `\nPrazo para escolher: até ${prazo}` : ''}\n\nMac Frois · (48) 99623-1894`,
    }),
  });
  if (!r.ok) throw new Error(`Brevo recusou o envio (${r.status}): ${(await r.text()).slice(0, 200)}`);
};

/** E-mail das fotos tratadas: o link do download e até quando ele fica aberto. */
export const enviarEmailEntrega = async (dados: {
  para: string; nome: string; titulo: string; link: string; codigo?: string | null; ate: string; capa?: string | null; copia?: boolean;
}) => {
  const chave = process.env.BREVO_API_KEY;
  if (!chave) throw new Error('E-mail não configurado (BREVO_API_KEY).');
  const primeiro = dados.nome.split(' ')[0];
  const ate = new Date(dados.ate).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' });
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#0a0a0a;font-family:Georgia,'Times New Roman',serif;color:#e8e5e0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
  <tr><td style="text-align:center;font:12px Arial,sans-serif;letter-spacing:4px;color:#d4a54a;text-transform:uppercase">Mac Frois · Estúdio de Retratos</td></tr>
  ${dados.capa ? `<tr><td style="padding:28px 0 0"><img src="${esc(dados.capa)}" width="560" alt="" style="width:100%;max-width:560px;height:auto;display:block;border:0"></td></tr>` : ''}
  <tr><td style="text-align:center;padding:36px 8px 0">
    <h1 style="margin:0;font-weight:normal;font-style:italic;font-size:40px;color:#ffffff">${esc(primeiro)},</h1>
    <p style="margin:18px 0 0;font:16px/1.7 Arial,sans-serif;color:#cfcac2">suas fotos tratadas estão prontas, em alta resolução, para você ver e baixar.</p>
  </td></tr>
  <tr><td align="center" style="padding:34px 0 8px">
    <a href="${esc(dados.link)}" style="display:inline-block;background:#d4a54a;color:#000;text-decoration:none;font:bold 13px Arial,sans-serif;letter-spacing:3px;text-transform:uppercase;padding:18px 36px">Baixar minhas fotos</a>
  </td></tr>
  <tr><td style="text-align:center;padding:18px 8px 0;font:14px/1.7 Arial,sans-serif;color:#9a958e">
    O download fica disponível <strong style="color:#e8e5e0">até ${esc(ate)}</strong>.<br>Baixe e guarde uma cópia com você.
    ${dados.codigo ? `<br><br>Sua senha de acesso, se for pedida:<br><span style="display:inline-block;margin-top:8px;font:bold 24px 'Courier New',monospace;letter-spacing:6px;color:#f0cf86">${esc(dados.codigo)}</span>` : ''}
  </td></tr>
  <tr><td style="text-align:center;padding:40px 8px 0;font:12px/1.7 Arial,sans-serif;color:#6b6660;border-top:1px solid #222">
    <br>${esc(dados.titulo)}<br>Dúvidas? Responda este e-mail ou chame no WhatsApp (48) 99623-1894.<br>Este link é pessoal: não compartilhe.
  </td></tr>
</table></td></tr></table></body></html>`;
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': chave, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: process.env.BREVO_SENDER_NAME ?? 'Mac Frois', email: process.env.BREVO_SENDER_EMAIL ?? 'contato@macfrois.com.br' },
      replyTo: { email: process.env.BREVO_REPLY_TO ?? 'contato@macfrois.com.br', name: 'Mac Frois' },
      to: [{ email: dados.para, name: dados.copia ? 'Mac Frois' : dados.nome }],
      subject: `${dados.copia ? `[Sua cópia · ${dados.nome}] ` : ''}${primeiro}, suas fotos tratadas estão prontas`,
      htmlContent: html,
      textContent: `${primeiro}, suas fotos tratadas estão prontas.\n\nVer e baixar: ${dados.link}${dados.codigo ? `\nSenha (se for pedida): ${dados.codigo}` : ''}\nDownload disponível até ${ate}.\n\nMac Frois · (48) 99623-1894`,
    }),
  });
  if (!r.ok) throw new Error(`Brevo recusou o envio (${r.status}): ${(await r.text()).slice(0, 200)}`);
};

/** Aviso para o próprio estúdio (por padrão, contato@macfrois.com.br; dá para trocar com AVISO_EMAIL). */
export const enviarAvisoEstudio = async (d: {
  situacao: 'concluida' | 'falta_pagar'; cliente: string; titulo: string; escolhidas: number; contratadas: number; total: number; link: string;
}) => {
  const chave = process.env.BREVO_API_KEY;
  if (!chave) throw new Error('E-mail não configurado (BREVO_API_KEY).');
  const concluida = d.situacao === 'concluida';
  const valor = d.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const assunto = concluida ? `${d.cliente} terminou a seleção` : `${d.cliente} escolheu as fotos (falta pagar)`;
  const linhas = [
    `${d.cliente} escolheu ${d.escolhidas} foto(s) em "${d.titulo}" (pacote com ${d.contratadas}).`,
    d.total > 0 ? (concluida ? `Pedido de ${valor} pago.` : `Pedido de ${valor} ainda sem pagamento confirmado.`) : 'Sem valor extra a pagar.',
  ];
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:32px 16px;background:#0a0a0a;font-family:Arial,sans-serif;color:#e8e5e0;text-align:center">
<p style="font-size:12px;letter-spacing:4px;color:#d4a54a;text-transform:uppercase">Estúdio Mac Frois</p>
<h1 style="font:italic 30px Georgia,serif;color:#fff">${esc(assunto)}</h1>
<p style="font-size:15px;line-height:1.7;color:#cfcac2">${linhas.map(esc).join('<br>')}</p>
<p style="margin-top:28px"><a href="${esc(d.link)}" style="display:inline-block;background:#d4a54a;color:#000;text-decoration:none;font-weight:bold;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:16px 28px">Abrir no painel</a></p>
</body></html>`;
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': chave, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Galerias Mac Frois', email: process.env.BREVO_SENDER_EMAIL ?? 'contato@macfrois.com.br' },
      to: [{ email: emailEstudio() }],
      subject: assunto,
      htmlContent: html,
      textContent: `${linhas.join('\n')}\n\nAbrir no painel: ${d.link}`,
    }),
  });
  if (!r.ok) throw new Error(`Brevo recusou o aviso (${r.status}).`);
};

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const enviarBrevo = async (corpo: { para: string; nome?: string; assunto: string; html: string; texto: string; remetente?: string }) => {
  const chave = process.env.BREVO_API_KEY;
  if (!chave) throw new Error('E-mail não configurado (BREVO_API_KEY).');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': chave, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: corpo.remetente ?? process.env.BREVO_SENDER_NAME ?? 'Mac Frois', email: process.env.BREVO_SENDER_EMAIL ?? 'contato@macfrois.com.br' },
      replyTo: { email: process.env.BREVO_REPLY_TO ?? 'contato@macfrois.com.br', name: 'Mac Frois' },
      to: [{ email: corpo.para, ...(corpo.nome ? { name: corpo.nome } : {}) }],
      subject: corpo.assunto, htmlContent: corpo.html, textContent: corpo.texto,
    }),
  });
  if (!r.ok) throw new Error(`Brevo recusou o envio (${r.status}): ${(await r.text()).slice(0, 200)}`);
};

const moldura = (miolo: string, rodape: string) => `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#0a0a0a;font-family:Georgia,'Times New Roman',serif;color:#e8e5e0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
  <tr><td style="text-align:center;font:12px Arial,sans-serif;letter-spacing:4px;color:#d4a54a;text-transform:uppercase">Mac Frois · Estúdio de Retratos</td></tr>
  ${miolo}
  <tr><td style="text-align:center;padding:40px 8px 0;font:12px/1.7 Arial,sans-serif;color:#6b6660;border-top:1px solid #222"><br>${rodape}<br>Dúvidas? Responda este e-mail ou chame no WhatsApp (48) 99623-1894.</td></tr>
</table></td></tr></table></body></html>`;

/** Confirmação ao cliente de um pedido de quadros/álbum pago, com o prazo de produção de cada item. */
export const enviarEmailImpressos = async (d: {
  para: string; nome: string; titulo: string; codigo: string; total: number;
  itens: { nome: string; detalhe: string; valor: number; dias: number | null }[];
}) => {
  const primeiro = d.nome.split(' ')[0];
  const linhas = d.itens.map((i) => `<tr><td style="padding:12px 0;border-bottom:1px solid #222;font:15px/1.5 Arial,sans-serif;color:#fff">${esc(i.nome)}<br><span style="color:#9a958e;font-size:13px">${esc(i.detalhe)}</span></td><td align="right" style="padding:12px 0;border-bottom:1px solid #222;font:14px Arial,sans-serif;color:#cfcac2;white-space:nowrap">${i.dias ? `produção em até ${i.dias} dias` : ''}</td></tr>`).join('');
  const html = moldura(`
  <tr><td style="text-align:center;padding:36px 8px 0">
    <h1 style="margin:0;font-weight:normal;font-style:italic;font-size:38px;color:#ffffff">Pedido confirmado, ${esc(primeiro)}.</h1>
    <p style="margin:18px 0 0;font:16px/1.7 Arial,sans-serif;color:#cfcac2">Recebi o seu pagamento (${esc(brl(d.total))}) e já vou cuidar das suas peças com todo o carinho.</p>
  </td></tr>
  <tr><td style="padding:28px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhas}</table></td></tr>
  <tr><td style="text-align:center;padding:26px 8px 0;font:14px/1.8 Arial,sans-serif;color:#9a958e">
    O prazo de produção conta a partir de hoje. Eu aviso você quando cada peça estiver pronta para retirar ou entregar. No álbum, você aprova o layout antes da impressão.<br>
    Pedido <strong style="color:#e8e5e0">${esc(d.codigo)}</strong>
  </td></tr>`, esc(d.titulo));
  const texto = `Pedido confirmado, ${primeiro}.\n\nRecebi o seu pagamento (${brl(d.total)}).\n\n${d.itens.map((i) => `- ${i.nome} (${i.detalhe})${i.dias ? ` · produção em até ${i.dias} dias` : ''}`).join('\n')}\n\nO prazo conta a partir de hoje. Eu aviso quando cada peça estiver pronta.\nPedido ${d.codigo}\n\nMac Frois · (48) 99623-1894`;
  await enviarBrevo({ para: d.para, nome: d.nome, assunto: `${primeiro}, seu pedido de quadros e álbum foi confirmado`, html, texto });
};

/** Aviso ao estúdio: cliente pagou quadros/álbum depois da entrega. */
export const enviarAvisoImpressos = async (d: { cliente: string; titulo: string; total: number; itens: string[]; link: string }) => {
  const assunto = `${d.cliente} pagou quadros/álbum (${brl(d.total)})`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:32px 16px;background:#0a0a0a;font-family:Arial,sans-serif;color:#e8e5e0;text-align:center">
<p style="font-size:12px;letter-spacing:4px;color:#d4a54a;text-transform:uppercase">Estúdio Mac Frois</p>
<h1 style="font:italic 30px Georgia,serif;color:#fff">${esc(assunto)}</h1>
<p style="font-size:15px;line-height:1.7;color:#cfcac2">${d.itens.map(esc).join('<br>')}<br><br>Galeria: ${esc(d.titulo)}</p>
<p style="margin-top:28px"><a href="${esc(d.link)}" style="display:inline-block;background:#d4a54a;color:#000;text-decoration:none;font-weight:bold;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:16px 28px">Abrir no painel</a></p>
</body></html>`;
  await enviarBrevo({ para: emailEstudio(), assunto, html, texto: `${assunto}\n${d.itens.join('\n')}\n\nAbrir no painel: ${d.link}`, remetente: 'Galerias Mac Frois' });
};

/** Lembrete automático ao cliente: um dia antes do fim do download, ou um dia antes de os arquivos serem apagados. */
export const enviarEmailLembrete = async (d: { tipo: 'download' | 'guarda'; para: string; nome: string; titulo: string; ate: string; link?: string }) => {
  const primeiro = d.nome.split(' ')[0];
  const ate = new Date(d.ate).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' });
  const download = d.tipo === 'download';
  const assunto = download ? `${primeiro}, amanhã termina o prazo para baixar as suas fotos` : `${primeiro}, as suas fotos serão excluídas amanhã`;
  const texto = download
    ? `o prazo para baixar as suas fotos termina amanhã (${ate}). Depois disso, o link deixa de funcionar. Se você já baixou tudo, pode ignorar este aviso.`
    : `amanhã (${ate}) termina o período de guarda e as suas fotos serão excluídas definitivamente dos meus arquivos. Quero confirmar se você já fez os downloads. Se fez, desconsidere este e-mail. Se ainda precisar de algo, fale comigo hoje.`;
  const html = moldura(`
  <tr><td style="text-align:center;padding:36px 8px 0">
    <h1 style="margin:0;font-weight:normal;font-style:italic;font-size:36px;color:#ffffff">${esc(primeiro)},</h1>
    <p style="margin:18px 0 0;font:16px/1.7 Arial,sans-serif;color:#cfcac2">${esc(texto)}</p>
  </td></tr>
  ${download && d.link ? `<tr><td align="center" style="padding:30px 0 8px"><a href="${esc(d.link)}" style="display:inline-block;background:#d4a54a;color:#000;text-decoration:none;font:bold 13px Arial,sans-serif;letter-spacing:3px;text-transform:uppercase;padding:18px 36px">Baixar minhas fotos</a></td></tr>` : ''}`, esc(d.titulo));
  await enviarBrevo({ para: d.para, nome: d.nome, assunto, html, texto: `${primeiro}, ${texto}${download && d.link ? `\n\nBaixar: ${d.link}` : ''}\n\nMac Frois · (48) 99623-1894` });
};
