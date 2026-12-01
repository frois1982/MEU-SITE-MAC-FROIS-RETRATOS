-- Registro dos downloads do cliente na entrega. Só acrescenta colunas novas: não apaga nem muda dados que já existem.
alter table public.entregas add column if not exists baixou_em      timestamptz;          -- primeiro download
alter table public.entregas add column if not exists baixou_ultimo  timestamptz;          -- último download
alter table public.entregas add column if not exists baixadas       jsonb not null default '[]';  -- códigos das fotos já baixadas ("zip" para o arquivo único)
