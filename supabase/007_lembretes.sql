-- Lembretes automáticos ao cliente (um dia antes do fim do download e um dia antes de apagar os arquivos).
-- Só acrescenta colunas novas: não apaga nem muda dados que já existem.
alter table public.entregas add column if not exists lembrete_download_em timestamptz;  -- quando saiu o aviso do fim do download
alter table public.entregas add column if not exists lembrete_guarda_em    timestamptz;  -- quando saiu o aviso dos 90 dias
