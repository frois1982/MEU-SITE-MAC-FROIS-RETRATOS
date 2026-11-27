-- Pix e cartão pelo Asaas: dados da cobrança em cada pedido. Só acrescenta colunas (não apaga nada).
-- Nenhum dado de cartão nem CPF é guardado.
alter table public.pedidos add column if not exists asaas_id text;
alter table public.pedidos add column if not exists asaas_parcelamento_id text;
alter table public.pedidos add column if not exists cobranca_url text;
alter table public.pedidos add column if not exists cartao_parcelas int check (cartao_parcelas between 1 and 12);
alter table public.pedidos add column if not exists cobranca_total numeric(10,2);
