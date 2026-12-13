-- Criticità cliente: nuova categoria 'vestibilita' ("Vestibilità / taglie"),
-- per le preferenze del cliente su vestibilità e taglie (es. "per la t-shirt
-- donna preferiscono una taglia in più"). Si aggiunge a 'taglie_in_ritardo',
-- che resta.
-- Da applicare a mano (SQL editor di Supabase o psql). Idempotente: si può
-- rieseguire senza errori.

begin;

-- Il check sul tag era stato creato in linea nella create table: il nome
-- lo ha dato Postgres (di norma client_issues_tag_check). Lo cerco per
-- colonna invece di fidarmi del nome.
do $$
declare c text;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.conrelid = 'public.client_issues'::regclass
      and con.contype = 'c'
      and att.attname = 'tag'
  loop
    execute format('alter table public.client_issues drop constraint %I', c);
  end loop;
end $$;

alter table public.client_issues
  add constraint client_issues_tag_check check (tag in (
    'pagamenti_lenti', 'modifiche_continue', 'taglie_in_ritardo', 'vestibilita',
    'contestazioni_qualita', 'referente_instabile', 'tempi_stretti', 'altro'));

commit;

-- Verifica (deve elencare anche 'vestibilita'):
-- select pg_get_constraintdef(oid) from pg_constraint
--  where conrelid = 'public.client_issues'::regclass and conname = 'client_issues_tag_check';
