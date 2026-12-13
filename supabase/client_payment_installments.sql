-- Condizioni del cliente: saldo diviso in N rate, ogni X giorni.
-- null o 1 = saldo in un'unica soluzione (comportamento precedente).
alter table public.clients add column if not exists payment_installments integer;
alter table public.clients add column if not exists payment_installment_every_days integer;
