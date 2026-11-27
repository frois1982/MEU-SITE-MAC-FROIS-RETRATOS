import path from 'path';
import fs from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Em desenvolvimento, roda as funções de /api (as mesmas que a Vercel roda em produção),
 * com o mesmo formato de req/res da Vercel: req.query, req.body, req.cookies, res.status().json().
 * Em produção este plugin não faz nada: quem atende /api é a Vercel.
 */
const apiLocal = (): Plugin => ({
  name: 'api-local',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = new URL(req.url || '/', 'http://localhost');
      const m = url.pathname.match(/^\/api\/([a-z0-9-]+)\/?$/i);
      if (!m) return next();
      try {
        const mod = await server.ssrLoadModule(`/api/${m[1]}.ts`);
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const bruto = Buffer.concat(chunks).toString('utf8');
        const r: any = req;
        r.query = Object.fromEntries(url.searchParams);
        try { r.body = bruto ? JSON.parse(bruto) : undefined; } catch { r.body = bruto; }
        r.cookies = Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((p) => {
          const i = p.indexOf('='); return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))];
        }));
        const s: any = res;
        s.status = (c: number) => { res.statusCode = c; return s; };
        s.json = (o: unknown) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); return s; };
        s.send = (o: unknown) => { res.end(typeof o === 'string' ? o : JSON.stringify(o)); return s; };
        await mod.default(r, s);
      } catch (e: any) {
        server.ssrFixStacktrace(e);
        console.error('[api-local]', e);
        if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ erro: 'Erro interno (veja o terminal).' })); }
      }
    });
  },
});

export default defineConfig(({ mode }) => {
  // As funções /api leem process.env (como na Vercel): carrega o .env.local também para elas.
  // O loadEnv dá preferência ao que já está em process.env; por isso, ao recarregar a configuração
  // (quando o .env.local muda), apagamos antes os valores que nós mesmos colocamos da última vez.
  const g = globalThis as any;
  for (const k of g.__chavesEnvLocal ?? []) delete process.env[k];
  const vars = loadEnv(mode, process.cwd(), '');
  // A chave do Asaas tem "$" no meio, e o loadEnv trocaria esses trechos por variáveis (a chave chegaria quebrada).
  // Por isso ela é lida direto do arquivo, sem substituição.
  const arquivoEnv = path.resolve(process.cwd(), '.env.local');
  const chaveAsaas = fs.existsSync(arquivoEnv) ? parseEnv(fs.readFileSync(arquivoEnv, 'utf8')).ASAAS_API_KEY : undefined;
  if (chaveAsaas !== undefined) vars.ASAAS_API_KEY = chaveAsaas;
  const doArquivo = Object.keys(vars).filter((k) => !(k in process.env));
  Object.assign(process.env, vars);
  g.__chavesEnvLocal = doArquivo;
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [
      react({
        jsxRuntime: 'automatic',
        jsxImportSource: 'react',
      }),
      apiLocal(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        external: [],
      },
    },
  };
});
