-- Stato SPEDITO: tutti gli articoli sono partiti ma almeno una spedizione è
-- ancora in viaggio. L'ordine diventa CONSEGNATO quando ogni spedizione ha la
-- sua data di consegna (orders.deliveries[].arrived): lo decide l'app
-- (src/lib/shipping.js), che scrive status e actual_delivery_date.
-- Qui solo il blocco del modulo taglie, che vale anche per un ordine spedito.
CREATE OR REPLACE FUNCTION public.order_form_is_locked(f order_forms)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT f.locked OR EXISTS (
    SELECT 1 FROM orders o WHERE o.id = f.order_id
      AND o.status IN ('IN PRODUZIONE','CONSEGNA PARZIALE','SPEDITO','CONSEGNATO','ANNULLATO'))
$function$;
