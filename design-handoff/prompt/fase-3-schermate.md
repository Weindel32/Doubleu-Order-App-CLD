Fase 3 del redesign dell'Order App: le schermate desktop, una per volta.

Questo file contiene un prompt per ogni schermata. Usane uno solo per sessione: un branch per schermata, merge e controllo prima della successiva. Ordine consigliato: 3a → 3b → 3c → 3d → 3e.

Regole comuni, da includere in ogni sessione:
- Leggi `design-handoff/DESIGN.md` per intero e apri la tavola indicata in `design-handoff/tavole/`. Se il documento e la tavola non coincidono, vale la tavola.
- Solo interfaccia: niente modifiche a logica, query Supabase, calcoli, stato, rotte, `api/` o PDF. Ogni funzione che esiste oggi deve restare raggiungibile.
- Usa solo i token di `src/tokens.js`, nessun colore scritto a mano. Nessuna dipendenza nuova.
- Alla fine: `npm run build` e `npm test` verdi, `npm version patch --no-git-tag-version`, commit e push del branch senza merge, e un riepilogo con i punti interpretati.

---

## 3a — Preventivi (`src/pages/Quotes.jsx`) · branch `redesign/fase-3a-preventivi`

Nessuna tavola dedicata: segui il pattern di `tavole/Ordini.html`.
- Schede Attivi / Standby / Persi come segmento con conteggio.
- Tabella: Cliente (nome + codice · data) · Stato trattativa (chip) · Articoli · Pricing · Totale · azioni.
- Azioni per riga: oggi sono 7 bottoni. Diventano **Modifica** (bottone secondario visibile) + menu ⋯ con PDF, Trattativa, Trasforma in ordine, Standby, Perso ed Elimina (in `ALERT`, con la conferma esistente).

## 3b — Ordini (`src/pages/Orders.jsx`) · branch `redesign/fase-3b-ordini`

Tavola: `tavole/Ordini.html`.
- Filtri di stato a segmento: Tutti (con conteggio), Confermati, In produzione, Consegnati, Da incassare, più un menu "Altri" per Consegna parziale e Annullati.
- Colonne: Cliente · Stato (chip, cliccabile per cambiarlo come oggi) · Consegna (data + "tra N giorni" oppure il ritardo in `ALERT`) · Totale (serif, allineato a destra) · Incassato (barra + "€ X di € Y") · ⋯.
- Le informazioni oggi visibili (riferimenti fattura FPR, spedizione, rate) restano: nella meta della riga o nel menu ⋯.
- Esporta CSV come bottone secondario nella testata.

## 3c — Editor ordine (`src/pages/NewOrder.jsx`, `src/components/PaymentsPanel.jsx` e componenti collegati) · branch `redesign/fase-3c-editor-ordine`

Tavola: `tavole/Ordine-editor.html`. Vale per Nuovo ordine e Modifica ordine (stesso file, oggi con i passi `STEPS`). Nuovo preventivo (`src/pages/NewQuote.jsx`) è un file separato: applica gli stessi pattern nella stessa sessione, solo se resta gestibile; altrimenti fallo in un branch `redesign/fase-3c2-preventivo`.
- Testata fissa con codice · data, cliente in serif, chip di stato cliccabile (sostituisce "Modifica stato ordine" del Riepilogo), referente · città, Pezzi e Totale a destra; sopra, "← Ordini", stato di salvataggio, Scarica PDF, Modulo taglie e ⋯.
- Schede sottili: Cliente e note · Articoli e prezzi · Taglie · Pagamenti · Consegne. Il contenuto di "Riepilogo" si ridistribuisce: stato in testata, importi nel piede della tabella kit, situazione pagamenti nella colonna laterale, lista consegne nella scheda Consegne.
- Articoli e prezzi: segmento della modalità prezzo, IVA e sconto come impostazioni compatte, kit in tabella con IVA e totale nel piede. Click su una riga = si apre in modifica con tutti i campi di oggi (categoria, codice DUSP, descrizione, colore, linea, pz omaggio, note articolo, duplica, rimuovi kit). "+ Aggiungi kit" sotto la tabella.
- Colonna laterale fissa con Pagamenti (barra, rate con pallino pieno/vuoto, condizioni concordate, "Applica condizioni") e Consegna.
- Taglie: griglie per articolo con caselle grandi, compilate evidenziate, totale per articolo.
- I form di Cliente e note: etichette normali (non maiuscole) sopra i campi, campi in griglia a 2–3 colonne, niente card dentro card.

## 3d — Dashboard (`src/pages/Dashboard.jsx`, `src/components/StatCard.jsx`, `src/components/RevenueCards.jsx`) · branch `redesign/fase-3d-dashboard`

Tavola: `tavole/Dashboard.html`.
- Testata: data in maiuscolo piccolo + "Buongiorno/Buonasera, Marco" in base all'ora.
- Fascia KPI unica: Fatturato anno (con variazione sull'anno prima e netto IVA), Da incassare (attesi · da pianificare), Ordini confermati (valore · in produzione), Preventivi aperti (fermi da oltre 10 giorni). Stessi calcoli di oggi.
- "Da fare" come lista a righe con tipo + pallino, cliente + meta, scadenza a destra (`ALERT` se scaduta). A destra le card Incassi (barra incassato/atteso) e Pipeline.

## 3e — Clienti, Prospect, Campionature, Analytics · un branch per pagina

Nessuna tavola dedicata: applica i pattern di DESIGN.md §5–7.
- Fascia KPI in alto, segmento filtri, tabella o lista a righe.
- Schede di dettaglio (es. scheda cliente in `src/components/ClientWorkspace.jsx`) con la stessa testata dell'editor ordine e sezioni separate da titoli, non da card annidate.
- Badge tipo cliente (Anchor, Allied, Scout, club, Shop attivo) come chip neutri.
- Analytics: grafici con `BRASS` come serie principale e `STEEL` come secondaria, assi e griglie in `LINE`, cifre tabulari.
