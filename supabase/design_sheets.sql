-- Riepilogo dei progetti della Design Sheet, per la sezione "Attivo sul
-- cliente". La Design Sheet tiene i suoi dati in un archivio privato su
-- Vercel Blob e a ogni salvataggio (solo in produzione) riscrive qui, con la
-- sua chiave secret, una riga per progetto collegato a un cliente o prospect
-- dell'Order App. Copia di sola consultazione: l'Order App la legge e basta.
CREATE TABLE IF NOT EXISTS design_sheets (
  id          text PRIMARY KEY,           -- id del progetto nella Design Sheet
  client_id   uuid,                        -- cliente Order App, se collegato
  prospect_id uuid,                        -- prospect Order App, se collegato
  client_name text,
  title       text,
  status      text,                        -- DA APPROVARE / APPROVATO
  revision    text,
  sheet_date  text,                        -- aaaa-mm-gg, data della scheda
  articles    integer NOT NULL DEFAULT 0,
  pdf_count   integer NOT NULL DEFAULT 0,
  updated_at  timestamptz,
  synced_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS design_sheets_client_idx ON design_sheets (client_id);
CREATE INDEX IF NOT EXISTS design_sheets_prospect_idx ON design_sheets (prospect_id);

ALTER TABLE design_sheets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS design_sheets_read ON design_sheets;
CREATE POLICY design_sheets_read ON design_sheets FOR SELECT TO authenticated USING (is_app_user());
