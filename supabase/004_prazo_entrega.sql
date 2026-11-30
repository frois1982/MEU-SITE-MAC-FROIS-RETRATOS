-- Prazo para entregar as fotos tratadas, escolhido em cada galeria (5, 10 ou 15 dias).
-- Só acrescenta uma coluna: não apaga nem muda dados que já existem. Galerias antigas ficam com 15.
alter table public.galerias add column if not exists entrega_dias int not null default 15 check (entrega_dias in (5, 10, 15));
