-- Nota sul ritardo di consegna: causa ('cliente' | 'produzione' | 'fornitore', null = non indicata)
-- e una riga di testo libero. save_order_atomic non le tocca: si scrivono a parte, come i tempi di produzione.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delay_cause text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delay_note text;
