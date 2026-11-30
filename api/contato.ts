// Recebe o formulário de contato do site: guarda a pessoa na lista "Contatos do site" do Brevo
// e manda a mensagem por e-mail ao Mac. Substitui o Formspree.
// Quem pede contato NÃO entra na newsletter. Quem marcar a caixa de novidades ganha o campo
// ACEITA_NOVIDADES, para ser usado em campanhas.
//
// Variáveis na Vercel:
//   BREVO_API_KEY    a mesma chave que o cadastro do site (api/subscribe.ts) já usa
//   CONTATO_DESTINO  opcional: para onde vai a mensagem. Sem ela, vai para contato@macfrois.com.br
//
// O destino é fixo no servidor: o visitante não escolhe para quem o e-mail vai.
// Este arquivo é independente de propósito (sem importar outros arquivos do projeto).

const REMETENTE = { name: "Formulário do site", email: "contato@macfrois.com.br" };
// Lista "Contatos do site" no Brevo. Nenhuma automação começa por ela.
const LISTA_CONTATOS = 9;

const LIMITES = { nome: 100, telefone: 40, email: 200, projeto: 120, mensagem: 5000 } as const;

// Anti-spam 1: pessoa não preenche o formulário inteiro em menos de 3 segundos.
const TEMPO_MINIMO_MS = 3000;
// Anti-spam 2: no máximo 5 envios por endereço de internet a cada 10 minutos.
// A contagem fica na memória do servidor, então é uma barreira simples, não uma garantia.
const JANELA_MS = 10 * 60 * 1000;
const MAXIMO_NA_JANELA = 5;
const envios = new Map<string, number[]>();

function passouDoLimite(ip: string, agora: number): boolean {
  const recentes = (envios.get(ip) ?? []).filter((t) => agora - t < JANELA_MS);
  if (recentes.length >= MAXIMO_NA_JANELA) {
    envios.set(ip, recentes);
    return true;
  }
  recentes.push(agora);
  if (envios.size > 500) envios.clear();
  envios.set(ip, recentes);
  return false;
}

// Campos de uma linha: sem quebras de linha nem caracteres de controle.
const umaLinha = (v: string) => v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim();
// O Brevo interpreta {{ }} e {% %}; separa as chaves para o texto do visitante sair como foi digitado.
const semModelo = (v: string) => v.replace(/\{(?=[{%])/g, "{ ");

async function guardarContato(
  apiKey: string,
  c: { nome: string; telefone: string; email: string; projeto: string; aceitaNovidades: boolean },
): Promise<boolean> {
  const [primeiro, ...resto] = c.nome.split(/\s+/);
  const attributes: Record<string, string | boolean> = { NOME: primeiro, TELEFONE: c.telefone };
  if (resto.length) attributes.SOBRENOME = resto.join(" ");
  if (c.projeto) attributes.PROJETO = c.projeto;
  // Só grava quando a pessoa marca. Sem marcar, não apaga uma autorização dada antes.
  if (c.aceitaNovidades) attributes.ACEITA_NOVIDADES = true;
  try {
    const resp = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      // updateEnabled: quem já existe continua nas listas em que estava e ganha esta.
      body: JSON.stringify({ email: c.email, attributes, listIds: [LISTA_CONTATOS], updateEnabled: true }),
      signal: AbortSignal.timeout(4000),
    });
    if (resp.ok) return true;
    let codigo = "";
    try { codigo = String(((await resp.json()) as any)?.code ?? ""); } catch {}
    console.error(`Contato: Brevo não guardou o contato (${resp.status} ${codigo}).`);
  } catch (err: any) {
    console.error(`Contato: sem resposta do Brevo ao guardar o contato (${err?.name}).`);
  }
  return false;
}

// Os registros não levam nome, e-mail, telefone nem a mensagem.
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido." });
  // Exigir JSON impede que um formulário de outro site envie por aqui direto pelo navegador.
  if (!String(req.headers?.["content-type"] ?? "").toLowerCase().startsWith("application/json")) {
    return res.status(415).json({ error: "Formato não aceito." });
  }

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    console.error("Contato: falta BREVO_API_KEY na Vercel.");
    return res.status(500).json({ error: "Configuração incompleta." });
  }

  let dados: any;
  try {
    // Na Vercel, ler req.body com JSON quebrado gera erro; por isso fica dentro do try.
    dados = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  } catch {
    dados = null;
  }
  if (!dados || typeof dados !== "object") return res.status(400).json({ error: "Mensagem ilegível." });

  // Anti-spam 3: campo escondido que só um robô preenche. Responde como sucesso para não ensinar o robô.
  if (dados.confirmacao_extra) {
    console.warn("Contato: descartado pelo campo escondido.");
    return res.status(200).json({ ok: true });
  }

  if (typeof dados.tempo !== "number" || !(dados.tempo >= TEMPO_MINIMO_MS)) {
    console.warn("Contato: envio rápido demais.");
    return res.status(400).json({ error: "Envio rápido demais. Espere alguns segundos e tente de novo." });
  }

  const campo = (k: keyof typeof LIMITES) => (typeof dados[k] === "string" ? dados[k].trim() : "");
  const nome = umaLinha(campo("nome"));
  const telefone = umaLinha(campo("telefone"));
  const email = campo("email").toLowerCase();
  const projeto = umaLinha(campo("projeto"));
  const mensagem = campo("mensagem");

  if (!nome || !telefone || !mensagem) return res.status(400).json({ error: "Preencha nome, telefone e mensagem." });
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email)) return res.status(400).json({ error: "E-mail inválido." });
  // Nada é cortado em silêncio: se passar do tamanho, a pessoa é avisada.
  const valores = { nome, telefone, email, projeto, mensagem };
  for (const k of Object.keys(LIMITES) as (keyof typeof LIMITES)[]) {
    if (valores[k].length > LIMITES[k]) return res.status(400).json({ error: `Texto longo demais no campo ${k}.` });
  }

  const ip = String(req.headers?.["x-real-ip"] ?? req.headers?.["x-forwarded-for"] ?? "").split(",")[0].trim() || "sem-ip";
  if (passouDoLimite(ip, Date.now())) {
    console.warn("Contato: muitos envios seguidos.");
    return res.status(429).json({ error: "Muitos envios seguidos. Tente mais tarde ou use o WhatsApp." });
  }

  const aceitaNovidades = dados.aceita_novidades === true;

  // Guarda o contato antes de mandar o e-mail: se o e-mail falhar, a pessoa não se perde.
  // Se guardar falhar, a mensagem é enviada do mesmo jeito e o e-mail avisa.
  const salvo = await guardarContato(apiKey, { nome, telefone, email, projeto, aceitaNovidades });

  const texto = [
    "Nova mensagem pelo formulário do site",
    "",
    `Nome: ${nome}`,
    `Telefone / WhatsApp: ${telefone}`,
    `E-mail: ${email}`,
    `Projeto de interesse: ${projeto || "não escolhido"}`,
    `Marcou que quer receber novidades: ${aceitaNovidades ? "sim" : "não"}`,
    "",
    "Mensagem:",
    mensagem,
    "",
    "Para responder, use o botão Responder: a resposta vai para o e-mail da pessoa.",
    salvo
      ? 'Contato guardado no Brevo, na lista "Contatos do site".'
      : "ATENÇÃO: não foi possível guardar este contato no Brevo. Confira os dados deste e-mail.",
  ].join("\n");

  try {
    const resp = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify({
        sender: REMETENTE,
        to: [{ email: process.env.CONTATO_DESTINO || "contato@macfrois.com.br" }],
        replyTo: { email, name: semModelo(nome).replace(/[<>",;]/g, " ").trim() || email },
        subject: semModelo(`Contato pelo site: ${nome}`),
        textContent: semModelo(texto),
        tags: ["contato-site"],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      let codigo = "";
      try { codigo = String(((await resp.json()) as any)?.code ?? ""); } catch {}
      console.error(`Contato: Brevo recusou (${resp.status} ${codigo}).`);
      return res.status(502).json({ error: "Não foi possível enviar agora." });
    }
  } catch (err: any) {
    console.error(`Contato: sem resposta do Brevo (${err?.name}).`);
    return res.status(502).json({ error: "Não foi possível enviar agora." });
  }

  console.log("Contato: mensagem enviada.");
  return res.status(200).json({ ok: true });
}
