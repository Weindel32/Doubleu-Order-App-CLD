Fase 1 del redesign dell'Order App: i token visivi. Solo stile, nessuna modifica di logica.

Prima di toccare il codice leggi `design-handoff/DESIGN.md` per intero e apri le tavole in `design-handoff/tavole/`, soprattutto `Sistema-visivo.html`.

Lavora su un branch nuovo `redesign/fase-1-token`, creato da `main` aggiornato.

Obiettivo: tutta l'app prende la nuova palette, la nuova tipografia e i nuovi componenti base, senza cambiare la struttura delle schermate (quella arriva nelle fasi successive).

1. `src/tokens.js`
   - Aggiungi i token del §2 di DESIGN.md.
   - I nomi esistenti (`NAVY`, `SURFACE`, `CREAM`, `MUTED`, `GOLD`, `CLAY`, `GREEN`, `BORDER`, `CLAY_TEXT`, `GREEN_TEXT`) restano esportati, perché li importano oltre 50 file, ma puntano ai valori nuovi: `NAVY`→`INK`, `SURFACE`→`SURFACE`, `CREAM`→`#EDE8DF`, `MUTED`→`#A7AFBF`, `GOLD`→`BRASS`, `CLAY_TEXT`→`ALERT`, `GREEN_TEXT`→`SUCCESS`, `BORDER`→`LINE`. `CLAY` e `GREEN` pieni non vanno più usati come riempimento: dove lo erano, applica la regola del bottone principale o del chip.
   - `STATUS_COLORS` e `badgeStyle`: chip neutro con pallino (§5). Il valore salvato resta in maiuscolo; l'etichetta mostrata diventa "In produzione", "Consegna parziale"…
   - `btnStyle(true)`: principale in ottone (`BRASS`, testo `INK`), niente maiuscolo. `btnStyle(false)` e `btnGoldStyle`: secondario (§5).
   - Stili condivisi `s`: `card`, `statCard` (mai più pieno arancio), `th`, `td`, `input`, `label`, `pageTitle`, `pageSub`, `cardTitle`, `statLabel`, `statValue` secondo i §3–5.
2. `src/index.css`: Inter al posto di Josefin Sans per tutta l'app (import Google Fonts: Cormorant Garamond 400/500/600 + Inter 400/500/600), `tabular-nums lining-nums` sul body, sfondo `INK`, scrollbar e focus con i colori nuovi. Tieni la regola dei 16px sugli input del telefono.
3. Colori scritti a mano: cerca in `src/` (esclusi i PDF del §11) gli esadecimali e gli `rgba(...)` ricorrenti e sostituiscili con i token. Priorità: `#ff8585`, `#8fbcf0`, `#1e2d50`, `#f0d47e`, `#1a2744`, gli `rgba(184,150,90,…)` (oro) e `rgba(196,98,58,…)` (clay). Dove un colore serviva a segnalare un problema usa `ALERT`; dove era decorativo usa `LINE`/`SURFACE`/`FAINT`.
4. Font scritti a mano: sostituisci `'Josefin Sans'` con Inter in tutti i componenti, tranne nei file PDF del §11.
5. Maiuscolo: togli `textTransform: 'uppercase'` da bottoni, voci di menu, chip e filtri. Lascialo solo su etichette di sezione, intestazioni di tabella ed etichette KPI.

Non toccare: logica, query, calcoli, rotte, `api/`, i PDF, la struttura JSX delle pagine. Non aggiungere dipendenze.

Alla fine:
- `npm run build` e `npm test` devono passare.
- Alza la versione con `npm version minor --no-git-tag-version`.
- Commit e push del branch, niente merge.
- Scrivimi un riepilogo: file toccati, colori scritti a mano rimasti e perché, e i punti in cui hai dovuto interpretare.
