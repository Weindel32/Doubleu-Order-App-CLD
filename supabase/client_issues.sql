-- Criticità cliente: esperienze negative registrate su un cliente
-- (pagamenti, modifiche, taglie, qualità…), con gravità e ordine di origine.
-- Applicata in produzione il 13/12/2026. Aree e collegamento al modello in client_issues_modello.sql (applicata il 13/12/2026).
create table public.client_issues (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  order_id    text references public.orders(id) on delete set null,
  tag         text not null check (tag in (
                'pagamenti_lenti', 'modifiche_continue', 'taglie_in_ritardo',
                'contestazioni_qualita', 'referente_instabile', 'tempi_stretti', 'altro')),
  severity    smallint not null default 2 check (severity between 1 and 3),  -- 1 bassa · 2 media · 3 alta
  occurred_on date not null default current_date,
  note        text,
  resolved    boolean not null default false,
  created_at  timestamptz not null default now()
);

create index client_issues_client_idx on public.client_issues (client_id) where not resolved;

alter table public.client_issues enable row level security;
create policy client_issues_all on public.client_issues
  for all to authenticated using (is_app_user()) with check (is_app_user());

-- Il modulo pubblico dei club non deve mai poterla leggere.
revoke all on public.client_issues from anon;
