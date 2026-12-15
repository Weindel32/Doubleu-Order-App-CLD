-- Articoli del catalogo di Kit Builder, per la ricerca del codice in Order
-- App. Kit Builder li riscrive tutti (si accede con l'utente di Order App)
-- ogni volta che il suo catalogo cambia: un articolo creato lì compare qui
-- senza toccare src/data/productCatalog.js. Order App aggiunge alla lista
-- fissa solo i codici che la lista non ha già: per quelli comanda il file.
CREATE TABLE IF NOT EXISTS products (
  id          text PRIMARY KEY,          -- id dell'articolo nel catalogo di Kit Builder
  code        text NOT NULL,             -- codice come scritto (es. LS425)
  description text NOT NULL,
  category    text NOT NULL,             -- una delle CATEGORIES di Order App
  line        text,                      -- Basic / LS24 / Premium
  unavailable jsonb,                     -- { kids: [...], adult: [...] } taglie che il produttore non fa
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_code_idx ON products (upper(replace(code, ' ', '')));

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS allow_all_authenticated ON products;
CREATE POLICY allow_all_authenticated ON products FOR ALL TO authenticated
  USING (is_app_user()) WITH CHECK (is_app_user());
