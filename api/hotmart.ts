// Recebe o aviso de compra da Hotmart (Webhook 2.0.0) e coloca o comprador na lista certa do Brevo.
// A entrada na lista é o que dispara a sequência de pós-compra de cada curso.
//
// Variáveis na Vercel:
//   HOTMART_HOTTOK  código de verificação da conta Hotmart (chega no cabeçalho X-HOTMART-HOTTOK)
//   BREVO_API_KEY   a mesma chave que o cadastro do site (api/subscribe.ts) já usa
//
// Este arquivo é independente de propósito (sem importar outros arquivos do projeto).
import { createHash, timingSafeEqual } from "node:crypto";

// Código do produto na Hotmart -> lista do Brevo
const LISTAS: Record<string, { lista: number; curso: string }> = {
  "7691626": { lista: 6, curso: "Iluminacao Profissional" },
  "7832613": { lista: 8, curso: "Retratos que Vendem" },
};

// Compara os códigos sem revelar, pelo tempo de resposta, quanto do código estava certo.
function mesmoCodigo(recebido: string, esperado: string): boolean {
  const a = createHash("sha256").update(recebido).digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b);
}

function primeiroNome(buyer: any): string {
  const nome = [buyer?.first_name, buyer?.name].find((v) => typeof v === "string" && v.trim());
  return nome ? nome.trim().split(/\s+/)[0].slice(0, 80) : "";
}

// Os registros não levam e-mail, nome, documento nem o corpo do aviso.
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido." });

  const hottok = process.env.HOTMART_HOTTOK;
  const apiKey = process.env.BREVO_API_KEY;
  if (!hottok || !apiKey) {
    console.error("Hotmart: falta HOTMART_HOTTOK ou BREVO_API_KEY na Vercel.");
    return res.status(500).json({ error: "Configuração incompleta." });
  }

  const recebido = req.headers?.["x-hotmart-hottok"];
  if (typeof recebido !== "string" || !mesmoCodigo(recebido, hottok)) {
    console.warn("Hotmart: aviso recusado, código de verificação ausente ou diferente.");
    return res.status(401).json({ error: "Não autorizado." });
  }

  let aviso: any;
  try {
    // Na Vercel, ler req.body com JSON quebrado gera erro; por isso fica dentro do try.
    aviso = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  } catch {
    aviso = null;
  }
  if (!aviso || typeof aviso !== "object") return res.status(400).json({ error: "Aviso ilegível." });

  // Só compra aprovada. Os outros eventos são aceitos (200) para a Hotmart não tratar como falha.
  if (aviso.event !== "PURCHASE_APPROVED") {
    console.log("Hotmart: evento ignorado:", String(aviso.event).slice(0, 60));
    return res.status(200).json({ ok: true, ignorado: "evento" });
  }

  const produto = String(aviso.data?.product?.id ?? "");
  const compra = String(aviso.data?.purchase?.transaction ?? "sem-codigo").slice(0, 40);
  const destino = Object.hasOwn(LISTAS, produto) ? LISTAS[produto] : undefined;
  if (!destino) {
    console.log("Hotmart: produto sem lista:", produto.slice(0, 20), "compra:", compra);
    return res.status(200).json({ ok: true, ignorado: "produto" });
  }

  const email = String(aviso.data?.buyer?.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Hotmart: compra aprovada sem e-mail válido. Compra:", compra);
    return res.status(400).json({ error: "Aviso sem e-mail do comprador." });
  }
  const nome = primeiroNome(aviso.data?.buyer);

  // Comprador entra só na lista do curso (não entra na newsletter).
  // Repetir o mesmo aviso não cria outro contato.
  try {
    const resp = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify({
        email,
        attributes: nome ? { NOME: nome } : {},
        listIds: [destino.lista],
        updateEnabled: true,
      }),
      signal: AbortSignal.timeout(8000),
    });

    // 201 = contato criado; 204 = contato que já existia, atualizado.
    if (!resp.ok) {
      let codigo = "";
      try { codigo = String(((await resp.json()) as any)?.code ?? ""); } catch {}
      console.error(`Hotmart: Brevo recusou (${resp.status} ${codigo}). Compra: ${compra}, lista ${destino.lista}.`);
      // Resposta de erro para a falha aparecer no histórico do webhook na Hotmart.
      return res.status(502).json({ error: "Falha ao cadastrar no Brevo." });
    }
  } catch (err: any) {
    console.error(`Hotmart: sem resposta do Brevo (${err?.name}). Compra: ${compra}.`);
    return res.status(502).json({ error: "Falha ao cadastrar no Brevo." });
  }

  console.log(`Hotmart: compra ${compra} (${destino.curso}) na lista ${destino.lista}.`);
  return res.status(200).json({ ok: true, lista: destino.lista });
}
