-- Cadastro de clientes (CRM) do estúdio. Só acrescenta: não apaga nem altera dados que já existem.
create table if not exists public.clientes (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null,
  whatsapp      text,
  email         text,
  empresa       text,
  cidade        text,
  observacoes   text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Cada galeria pode apontar para um cliente. Apagar o cliente não apaga as galerias dele.
alter table public.galerias add column if not exists cliente_id uuid references public.clientes(id) on delete set null;

create or replace function public.tocar_atualizado_em() returns trigger
language plpgsql as $$ begin new.atualizado_em = now(); return new; end $$;
create or replace trigger clientes_tocar before update on public.clientes
  for each row execute function public.tocar_atualizado_em();

-- Mesma proteção das outras tabelas: acesso só pelo servidor do site.
alter table public.clientes enable row level security;
revoke all on public.clientes from anon, authenticated;
