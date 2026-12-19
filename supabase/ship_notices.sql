-- Registro degli avvisi di spedizione inviati al cliente per email.
-- Una riga per invio (anche ripetuto), scritta da api/ship-notice-email.js
-- dopo la conferma di Resend. Serve all'app per mostrare quali spedizioni
-- sono già state comunicate e quando.

create table if not exists public.ship_notices (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('ordine', 'campioni')),
  order_id    text references public.orders(id) on update cascade on delete cascade,
  delivery_id text,
  sample_id   uuid references public.sample_shipments(id) on delete cascade,
  channel     text not null default 'email',
  recipient   text not null,
  sent_at     timestamptz not null default now(),
  sent_by     text,
  resend_id   text,
  check ((kind = 'ordine' and order_id is not null and delivery_id is not null) or (kind = 'campioni' and sample_id is not null))
);

create index if not exists ship_notices_order_idx  on public.ship_notices (order_id, delivery_id);
create index if not exists ship_notices_sample_idx on public.ship_notices (sample_id);

alter table public.ship_notices enable row level security;
drop policy if exists ship_notices_all on public.ship_notices;
create policy ship_notices_all on public.ship_notices
  for all using (is_app_user()) with check (is_app_user());
