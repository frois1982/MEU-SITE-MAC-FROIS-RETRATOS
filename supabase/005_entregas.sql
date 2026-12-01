-- Entrega das fotos tratadas. Os originais ficam no Google Drive do Mac; aqui vai só a ligação com a pasta.
-- Só cria uma tabela nova: não apaga nem muda dados que já existem.
create table if not exists public.entregas (
  galeria_id   uuid primary key references public.galerias(id) on delete cascade,
  pasta_id     text not null unique,                    -- uma pasta do Drive serve a um cliente só
  pasta_nome   text not null,
  arquivos     jsonb not null default '[]',             -- [{id, nome, tamanho, tipo, sala, largura, altura, previa}]
  status       text not null default 'preparando'
               check (status in ('preparando','liberada','encerrada')),
  liberada_em  timestamptz,
  expira_em    timestamptz,                             -- fim do download (até 15 dias)
  apagar_em    timestamptz,                             -- fim da guarda (90 dias)
  criada_em    timestamptz not null default now()
);

-- Mesma proteção das outras tabelas: acesso só pelo servidor do site.
alter table public.entregas enable row level security;
revoke all on public.entregas from anon, authenticated;
