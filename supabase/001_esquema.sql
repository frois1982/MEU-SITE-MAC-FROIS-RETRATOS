-- Plataforma de galerias Mac Frois: esquema do banco (Supabase / Postgres).
-- Segurança: RLS ligado em todas as tabelas e NENHUMA política pública.
-- Ou seja, a chave pública (anon) não lê nada. Todo acesso passa pelas funções do site (/api),
-- que usam a chave de serviço no servidor e conferem o link/senha do cliente ou o login do Mac.

create extension if not exists pgcrypto;

-- Galeria de uma sessão (um cliente).
create table if not exists public.galerias (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,                 -- parte do link: macfrois.com.br/galeria/<slug>
  cliente_nome     text not null,
  cliente_email    text,
  cliente_whatsapp text,
  titulo           text not null,
  data_sessao      date,
  prazo            date,                                 -- prazo para a escolha
  fotos_contratadas int  not null default 10 check (fotos_contratadas >= 0),
  faixas           jsonb not null default '[{"de":1,"ate":4,"preco":40},{"de":5,"ate":9,"preco":37},{"de":10,"ate":19,"preco":35},{"de":20,"ate":40,"preco":30}]',
  senha_hash       text,                                 -- opcional: senha do cliente (hash, nunca o texto)
  capa_foto_id     uuid,
  status           text not null default 'rascunho'
                   check (status in ('rascunho','enviada','selecao_finalizada','entregue','arquivada')),
  criada_em        timestamptz not null default now(),
  atualizada_em    timestamptz not null default now()
);

-- Fotos (prévias geradas pela pré-curadoria, guardadas no Cloudflare R2).
create table if not exists public.fotos (
  id          uuid primary key default gen_random_uuid(),
  galeria_id  uuid not null references public.galerias(id) on delete cascade,
  arquivo     text not null,                            -- nome original do arquivo (para achar no Lightroom)
  chave_r2    text not null,                            -- caminho do arquivo no R2
  largura     int,
  altura      int,
  ordem       int not null default 0,
  criada_em   timestamptz not null default now(),
  unique (galeria_id, arquivo)
);
create index if not exists fotos_galeria_ordem on public.fotos (galeria_id, ordem);

alter table public.galerias
  drop constraint if exists galerias_capa_fk,
  add constraint galerias_capa_fk foreign key (capa_foto_id) references public.fotos(id) on delete set null;

-- Fotos escolhidas pelo cliente.
create table if not exists public.selecoes (
  galeria_id  uuid not null references public.galerias(id) on delete cascade,
  foto_id     uuid not null references public.fotos(id) on delete cascade,
  criada_em   timestamptz not null default now(),
  primary key (galeria_id, foto_id)
);

-- Pedidos (fotos extras e produtos). Pix com valor direto na Cora: o Mac confirma o pagamento no painel.
create table if not exists public.pedidos (
  id          uuid primary key default gen_random_uuid(),
  galeria_id  uuid not null references public.galerias(id) on delete cascade,
  codigo      text not null unique,                    -- vai no Pix (txid) e aparece no extrato
  itens       jsonb not null default '[]',
  total       numeric(10,2) not null default 0 check (total >= 0),
  forma       text not null default 'pix' check (forma in ('pix','cartao','sem_custo')),
  status      text not null default 'aguardando_pagamento'
              check (status in ('aguardando_pagamento','pago','cancelado')),
  criado_em   timestamptz not null default now(),
  pago_em     timestamptz
);
create index if not exists pedidos_galeria on public.pedidos (galeria_id, criado_em desc);

-- Mantém "atualizada_em" em dia.
create or replace function public.tocar_atualizada_em() returns trigger
language plpgsql as $$ begin new.atualizada_em = now(); return new; end $$;
drop trigger if exists galerias_tocar on public.galerias;
create trigger galerias_tocar before update on public.galerias
  for each row execute function public.tocar_atualizada_em();

-- RLS ligado e sem políticas: acesso só pelo servidor.
alter table public.galerias enable row level security;
alter table public.fotos    enable row level security;
alter table public.selecoes enable row level security;
alter table public.pedidos  enable row level security;
revoke all on public.galerias, public.fotos, public.selecoes, public.pedidos from anon, authenticated;

-- No máximo UM pedido em aberto por galeria (evita pedidos duplicados por clique duplo ou internet lenta).
create unique index if not exists pedidos_um_aberto_por_galeria
  on public.pedidos (galeria_id) where status = 'aguardando_pagamento';

-- Senha de acesso gerada automaticamente ao liberar a galeria (vai no e-mail e na mensagem de WhatsApp).
-- Fica legível para o Mac poder reenviar; a conferência usa senha_hash.
alter table public.galerias add column if not exists codigo_acesso text;
alter table public.galerias add column if not exists email_enviado_em timestamptz;
