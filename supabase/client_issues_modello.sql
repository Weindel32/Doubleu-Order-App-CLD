-- Criticità cliente, seconda versione: aree di prodotto e di relazione,
-- collegamento facoltativo al modello, soluzione adottata.
--
-- Una criticità di PRODOTTO (vestibilità, materiali, qualità, personalizzazione)
-- può riguardare un modello (codice SP) o una categoria: l'avviso compare
-- nell'editor solo se quel modello o quella categoria è nell'ordine, anche
-- quando la criticità è risolta, insieme alla soluzione adottata.
-- Una criticità di RELAZIONE (pagamenti, modifiche, tempi…) riguarda il club
-- intero e compare finché è aperta.
--
-- Additiva: nessuna colonna rimossa. L'unico valore rinominato è
-- 'contestazioni_qualita' -> 'qualita' (al 13/12/2026 la tabella è vuota).
-- Si può rieseguire. Applicata in produzione il 13/12/2026.
begin;

alter table public.client_issues
  add column if not exists sp          text,  -- codice modello come scritto nell'ordine (es. 'LS305')
  add column if not exists category    text,  -- categoria articolo (es. 'T-Shirt Ws') se manca il codice
  add column if not exists model_label text,  -- descrizione leggibile (es. 'T-Shirt Slam Donna')
  add column if not exists solution    text,  -- soluzione o precauzione da ripetere al riordino
  add column if not exists resolved_on date;

-- Toglie il vecchio vincolo sul tag, qualunque nome abbia.
do $$
declare c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.conrelid = 'public.client_issues'::regclass
      and con.contype = 'c'
      and att.attname = 'tag'
  loop
    execute format('alter table public.client_issues drop constraint %I', c.conname);
  end loop;
end $$;

update public.client_issues set tag = 'qualita' where tag = 'contestazioni_qualita';

alter table public.client_issues add constraint client_issues_tag_check check (tag in (
  -- prodotto
  'vestibilita', 'materiali', 'qualita', 'personalizzazione',
  -- relazione
  'pagamenti_lenti', 'modifiche_continue', 'taglie_in_ritardo', 'tempi_stretti',
  'referente_instabile', 'interlocutori_multipli', 'pressione_prezzo', 'consegna', 'altro'));

-- L'editor legge tutte le criticità del club, anche risolte.
create index if not exists client_issues_client_all_idx on public.client_issues (client_id);

commit;

-- Verifica:
-- select conname, pg_get_constraintdef(oid) from pg_constraint
--  where conrelid = 'public.client_issues'::regclass and contype = 'c';
-- select column_name from information_schema.columns
--  where table_schema = 'public' and table_name = 'client_issues' order by ordinal_position;
