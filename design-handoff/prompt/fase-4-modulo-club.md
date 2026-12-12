Fase 4 del redesign dell'Order App: il modulo taglie pubblico per i club. Solo interfaccia.

Leggi `design-handoff/DESIGN.md` (§9) e apri `design-handoff/tavole/Modulo-taglie-club.html`. Il file è `src/pages/ClientOrderForm.jsx` (rotta `/taglie/<token>`).

Lavora su un branch nuovo `redesign/fase-4-modulo-club`, creato da `main` aggiornato.

- Resta su fondo chiaro: aggiorna l'oggetto colori `C` con i valori della variante chiara del §2.
- Tipografia: Cormorant per marchio, nome club e titoli; Inter per tutto il resto, con cifre tabulari. Togli Josefin Sans.
- Ogni capo è una card bianca, raggio 16, con nome, colore, stato "N di M" (verde quando è completo) e barra di avanzamento.
- Griglia taglie con caselle alte 46px, quelle compilate evidenziate. Le etichette restano quelle di oggi (taglie adulto, bambino, taglia unica).
- Barra fissa in basso con i pezzi inseriti, lo stato della bozza e il bottone "Rivedi e invia" (sfondo `#111D38`, alto 48px).
- Tutti gli stati esistenti mantengono la loro funzione e il loro testo: anteprima, bozza salvata, inviato, scaduto, richiesta modifiche, PDF.
- Nessun prezzo, nessun dato interno: come oggi.
- Verifica a 375px e 390px di larghezza: nessuno scorrimento orizzontale, testo degli input almeno 16px.

Non toccare la logica di salvataggio e invio (`src/lib/orderForms.js`) né il PDF delle taglie (`src/lib/sizesPdf.js`).

Alla fine: `npm run build` e `npm test` verdi, `npm version patch --no-git-tag-version`, commit e push del branch senza merge, e un riepilogo.
