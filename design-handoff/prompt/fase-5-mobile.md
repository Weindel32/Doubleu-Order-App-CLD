Fase 5 del redesign dell'Order App: l'app per il telefono (`src/mobile/`). Solo interfaccia.

Leggi `design-handoff/DESIGN.md` (§5, §8) e apri le tavole in `design-handoff/tavole/`: valgono gli stessi token e pattern del desktop, adattati al telefono.

Lavora su un branch nuovo `redesign/fase-5-mobile`, creato da `main` aggiornato. Le fasi 1–4 devono essere già in produzione.

- Barra schede in basso: resta com'è nella struttura (Home, Ordini, Preventivi, Clienti, Altro); icone e testo in `FAINT`, scheda attiva in `CREAM` con indicatore sottile. Niente ottone se non sul bottone principale.
- Testata: titolo della pagina in Cormorant; in Home il marchio DOUBLEU.
- Liste (ordini, preventivi, clienti, prospect, campioni): righe con nome 15–16px/500, meta 13px `FAINT`, a destra importo o scadenza, chip di stato con pallino. Separatori `LINE_SOFT` invece di card per ogni riga.
- Home: fascia KPI su due colonne + lista "Da fare" come in `tavole/Dashboard.html`.
- Dettaglio ordine e preventivo (`MobileOrderDetail.jsx`, `MobileQuoteDetail.jsx`): testata come l'editor ordine, impilata (codice, cliente, chip di stato, pezzi e totale), poi le sezioni.
- Bottoni e input alti 46–48px, testo degli input almeno 16px (la regola in `index.css` resta), aree tattili di almeno 44px.
- Mantieni `pfs()` di `src/lib/viewport.js` per i componenti condivisi con il desktop.

Non toccare logica, query, calcoli, rotte, `api/` e PDF. Nessuna dipendenza nuova.

Alla fine: `npm run build` e `npm test` verdi, `npm version patch --no-git-tag-version`, commit e push del branch senza merge, e un riepilogo. Verifica a 375px e 390px.
