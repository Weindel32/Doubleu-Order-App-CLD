Fase 2 del redesign dell'Order App: la cornice. Solo stile e layout, nessuna modifica di logica.

Rileggi `design-handoff/DESIGN.md` (§6) e apri `design-handoff/tavole/Dashboard.html`: sidebar e barra in alto vanno riprodotte con i valori della tavola.

Lavora su un branch nuovo `redesign/fase-2-cornice`, creato da `main` aggiornato (la Fase 1 deve essere già in produzione).

1. Sidebar (oggi in `src/App.jsx` e negli stili `s.sidebar`, `s.navItem`, `s.logo` di `src/tokens.js`):
   - pannello sospeso: margine 12, raggio 16, bordo `LINE`, sfondo `SIDEBAR`;
   - gruppi OPERATIVO / RELAZIONI / ANALISI con le voci del §6;
   - menu monocromo: icone e contatori in `CREAM`, voce attiva `SIDEBAR_ACTIVE`, hover `SIDEBAR_HOVER`, niente ottone e niente bordo laterale colorato;
   - in fondo: avatar + "Marco · Account e impostazioni", che apre un menu con Aggiorna, Cambia password, Esci e la versione dell'app;
   - togli dalla sidebar "+ Nuovo preventivo", "+ Nuovo ordine" e il blocco BUILD.
2. Barra in alto: ricerca globale (il `GlobalSearch` esistente, con suggerimento ⌘K) a sinistra; a destra "Nuovo preventivo" (secondario) e "Nuovo ordine" (principale), che aprono gli stessi flussi di oggi.
3. Testata di pagina condivisa: etichetta maiuscola piccola sopra, `h1` Cormorant 48px sotto, azioni a destra. Applicala a tutte le pagine desktop, senza cambiare il contenuto sotto.
4. Area contenuto: `max-width` 1120–1180px centrata, padding come la tavola.
5. Sotto i 900px di larghezza la sidebar si comprime o diventa un menu; il telefono continua a usare l'app mobile come oggi.

Non toccare: logica, query, calcoli, rotte, `api/`, i PDF, il contenuto delle singole pagine. Non aggiungere dipendenze.

Alla fine: `npm run build` e `npm test` verdi, versione `npm version patch --no-git-tag-version`, commit e push del branch senza merge, e un riepilogo di cosa hai cambiato e dove hai interpretato.
