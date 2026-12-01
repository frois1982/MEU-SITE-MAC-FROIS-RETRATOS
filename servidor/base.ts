// Peças compartilhadas pelas funções de /api (rodam só no servidor: nunca importar no navegador).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const exigir = (nome: string) => {
  const v = process.env[nome];
  if (!v) throw new Error(`Configuração ausente: ${nome}`);
  return v;
};

// ——— Banco (Supabase, chave secreta: ignora RLS, por isso só existe aqui no servidor) ———
let _db: SupabaseClient | null = null;
export const db = () =>
  (_db ??= createClient(exigir('SUPABASE_URL'), exigir('SUPABASE_SECRET_KEY'), { auth: { persistSession: false } }));

// ——— Fotos (Cloudflare R2, bucket privado) ———
let _s3: S3Client | null = null;
const s3 = () =>
  (_s3 ??= new S3Client({
    region: 'auto',
    endpoint: exigir('R2_ENDPOINT'),
    credentials: { accessKeyId: exigir('R2_ACCESS_KEY_ID'), secretAccessKey: exigir('R2_SECRET_ACCESS_KEY') },
  }));
const bucket = () => exigir('R2_BUCKET');

export const chaveFoto = (galeriaId: string, tipo: 'p' | 'm', arquivo: string) => `g/${galeriaId}/${tipo}/${arquivo}`;

/** Link temporário para VER uma foto (padrão: 3 horas). */
export const linkLeitura = (chave: string, segundos = 3 * 3600) =>
  getSignedUrl(s3(), new GetObjectCommand({ Bucket: bucket(), Key: chave }), { expiresIn: segundos });

/** Link temporário para o painel ENVIAR uma foto direto ao R2. */
export const linkEnvio = (chave: string, tipo: string) =>
  getSignedUrl(s3(), new PutObjectCommand({ Bucket: bucket(), Key: chave, ContentType: tipo }), { expiresIn: 3600 });

export const apagarArquivos = async (chaves: string[]) => {
  for (let i = 0; i < chaves.length; i += 900) {
    const lote = chaves.slice(i, i + 900);
    if (!lote.length) continue;
    const r = await s3().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: lote.map((Key) => ({ Key })) } }));
    // O pedido dá certo mesmo quando algum arquivo não é apagado: a falha só aparece nesta lista.
    if (r.Errors?.length) throw new Error(`${r.Errors.length} arquivo(s) não foram apagados do armazenamento (${r.Errors[0].Code}).`);
  }
};

// ——— Sessões assinadas (cookie HttpOnly com HMAC) ———
const segredo = () => exigir('SESSAO_SEGREDO');
const b64 = (s: string) => Buffer.from(s).toString('base64url');

export const criarSessao = (dados: Record<string, unknown>, horas: number) => {
  const corpo = b64(JSON.stringify({ ...dados, exp: Date.now() + horas * 3600_000 }));
  return `${corpo}.${createHmac('sha256', segredo()).update(corpo).digest('base64url')}`;
};

export const lerSessao = (token?: string): Record<string, any> | null => {
  if (!token || !token.includes('.')) return null;
  const [corpo, assinatura] = token.split('.');
  const esperada = createHmac('sha256', segredo()).update(corpo).digest('base64url');
  const a = Buffer.from(assinatura), b = Buffer.from(esperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    return dados.exp > Date.now() ? dados : null;
  } catch { return null; }
};

export const cookie = (nome: string, valor: string, horas: number, req: any) => {
  const seguro = (req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
  return `${nome}=${encodeURIComponent(valor)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.round(horas * 3600)}${seguro}`;
};

// ——— Senhas (scrypt; nunca guardamos o texto) ———
export const hashSenha = (senha: string) => {
  const sal = randomBytes(16).toString('hex');
  return `${sal}:${scryptSync(senha, sal, 32).toString('hex')}`;
};
export const conferirSenha = (senha: string, guardado?: string | null) => {
  if (!guardado) return false;
  const [sal, hash] = guardado.split(':');
  const a = scryptSync(senha, sal, 32), b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
};
export const iguaisSeguro = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const erro = (res: any, status: number, mensagem: string) => res.status(status).json({ erro: mensagem });
