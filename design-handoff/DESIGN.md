# DOUBLEU Order App — Redesign premium

Specifica del redesign. Vale per tutte le fasi. Le tavole in `tavole/` sono il riferimento visivo: aprile nel browser e prendi da lì i valori esatti (colori, misure, raggi, spaziature). Se questo documento e una tavola non coincidono, vale la tavola.

Tavole:
- `tavole/Dashboard.html` — dashboard, sidebar, barra in alto, fascia KPI, lista "Da fare"
- `tavole/Ordini.html` — archivio ordini: filtri, tabella, chip di stato, azioni di riga
- `tavole/Ordine-editor.html` — editor ordine (vale anche per Nuovo ordine e Nuovo preventivo)
- `tavole/Modulo-taglie-club.html` — pagina pubblica `/taglie/<token>`, variante chiara, telefono
- `tavole/Sistema-visivo.html` — palette, tipografia, componenti

Le tavole sono HTML statico autonomo: i dati mostrati sono quelli reali di dicembre 2026 e servono solo da esempio.

---

## 1. Principio

L'identità resta: blu notte, serif, ottone. Cambia la disciplina.
- **Un solo accento.** L'ottone è il bottone principale e poco altro. La terracotta compare solo per ritardi e allerte, così quando compare significa qualcosa.
- **Due voci tipografiche.** Serif solo per titoli e cifre grandi; tutto il resto in sans con cifre tabulari.
- **Meno contenitori.** Linee sottili e tabelle invece di card dentro card.
- **Una azione visibile per riga.** Le altre nel menu ⋯.

## 2. Colori

| Token nuovo | Valore | Uso |
|---|---|---|
| `INK` | `#0B1120` | sfondo pagina |
| `SURFACE` | `#0E1628` | card, tabelle, pannelli |
| `SURFACE_2` | `#111A2E` | campi input, ricerca |
| `RAISED` | `#1A2540` | segmento attivo, traccia delle barre |
| `SIDEBAR` | `#1C2740` | sidebar sospesa |
| `SIDEBAR_ACTIVE` | `#2B3859` | voce di menu attiva |
| `SIDEBAR_HOVER` | `#243150` | voce di menu al passaggio |
| `CREAM` | `#EDE8DF` | testo primario |
| `MUTED` | `#A7AFBF` | testo secondario |
| `FAINT` | `#8A93A6` | etichette, meta, intestazioni di tabella (minimo per testo) |
| `NAV_TEXT` | `#C9CFDB` | voci di menu |
| `NAV_LABEL` | `#A3ACBF` | etichette di gruppo nel menu |
| `BRASS` | `#C9A86A` | bottone principale, barre di avanzamento, link |
| `BRASS_HOVER` | `#E2C68E` | hover di link |
| `ALERT` | `#E08A5E` | ritardi, scadenze superate, errori |
| `SUCCESS` | `#7FBF9A` | incassato, consegnato, salvato |
| `STEEL` | `#6E7DA0` | stati neutri, seconde serie nei grafici |
| `LINE` | `rgba(237,232,223,0.08)` | bordi di card e tabelle |
| `LINE_SOFT` | `rgba(237,232,223,0.07)` | separatori tra righe |
| `LINE_STRONG` | `rgba(237,232,223,0.14)` | bordo dei bottoni secondari |

Variante chiara (solo pagine pubbliche per i club, vedi §9): sfondo `#F6F2EA`, card `#FFFFFF`, bordo `#E4DCCD`, testo `#111D38`, secondario `#5F6A80`, accento `#7A5F30`, successo `#2F7A51`, campo compilato bordo `#C9B28A` sfondo `#FBF6EC`.

Regole:
- Nessun colore scritto a mano nei componenti: solo token da `src/tokens.js`.
- Nessun riempimento colorato di grandi superfici (niente card arancioni, niente badge pieni).
- Testo mai sotto `FAINT` su `INK`/`SURFACE` (contrasto ≥ 4.5:1).

## 3. Tipografia

- **Cormorant Garamond 500**: titoli di pagina (`h1` 48px, line-height 1.05), titoli di sezione (26px), cifre hero (KPI 44px, totali 20–36px).
- **Inter 400/500/600**: tutto il resto. Corpo 14px; righe di tabella 15px/500 per il nome, 12.5px per la meta; bottoni 13px.
- **Cifre**: `font-variant-numeric: tabular-nums lining-nums` su importi, date, codici, quantità. Importi allineati a destra.
- **Maiuscolo spaziato** (`letter-spacing .1–.12em`, 11–12px, colore `FAINT`): solo etichette di sezione, intestazioni di tabella, etichette KPI. Mai su bottoni, voci di menu, chip di stato, filtri.
- Josefin Sans esce dall'app (resta solo dove serve ai PDF, vedi §11).

## 4. Forme e spazi

- Raggi: 8 (voci di menu, campi piccoli) · 10 (bottoni, input) · 14 (card, tabelle) · 16 (sidebar, card del modulo club).
- Spaziatura su base 4. Padding card 22–28px. Gap verticale tra blocchi di pagina 28–36px.
- Altezza bottoni e input: 40px su desktop, 46–48px sul telefono.
- Contenuto con `max-width` 1120–1180px, centrato.

## 5. Componenti

**Bottoni**
- Principale: sfondo `BRASS`, testo `INK`, 600 13px. Uno solo per schermata.
- Secondario: trasparente, bordo `LINE_STRONG`, testo `CREAM`, 500 13px.
- Icona/menu: 40×40 (34×34 in tabella), bordo `rgba(237,232,223,.1)`, glifo ⋯.
- Distruttivo: secondario con testo `ALERT`, solo dentro menu o conferme.

**Chip di stato**: altezza 26, raggio 13, bordo `rgba(237,232,223,.12)`, testo `CREAM` 12.5px, pallino 6px colorato. Colori del pallino:
- PREVENTIVO `FAINT` · CONFERMATO `BRASS` · IN PRODUZIONE `STEEL` · CONSEGNA PARZIALE `ALERT` · CONSEGNATO `SUCCESS` · ANNULLATO `#5F6878`
- Testo in maiuscolo/minuscolo normale ("In produzione"), non tutto maiuscolo. I valori salvati nel DB non cambiano: cambia solo l'etichetta mostrata.

**Tabelle**: contenitore `SURFACE`, bordo `LINE`, raggio 14. Intestazioni 11.5px maiuscolo spaziato `FAINT`. Righe separate da `LINE_SOFT`, padding 16–18px, hover `#121B2F`. Prima colonna: nome 15px/500 + meta 12.5px `FAINT`. Ultima colonna: un solo bottone ⋯. Tabelle larghe in un box con `overflow-x: auto`.

**Filtri**: segmento (contenitore `SURFACE`, padding 4, raggio 10), voce attiva `RAISED`, conteggio in `FAINT`.

**Fascia KPI**: un solo contenitore diviso da linee verticali `LINE_SOFT`, non card separate. Etichetta maiuscola, cifra serif 44px, riga di dettaglio 12.5px.

**Avanzamento** (incassi, taglie): barra 4–6px, traccia `RAISED`, riempimento `BRASS` (incassato) + `STEEL` (atteso).

**Input**: sfondo `SURFACE_2`, bordo `LINE`, raggio 10, altezza 40; focus: bordo `BRASS` + anello `rgba(201,168,106,.35)`. Etichetta sopra il campo, 13px/500 `MUTED`, non maiuscola.

**Lista "Da fare"**: righe a griglia (tipo · cliente+meta · scadenza). Tipo con pallino colorato, niente barre laterali colorate.

## 6. Cornice (layout)

- **Sidebar sospesa**: margine 12px, raggio 16, bordo `LINE`, sfondo `SIDEBAR`, larghezza 232–248px. Marchio DOUBLEU (Cormorant 24px, spaziatura .32em) + "ORDER APP". Gruppi: OPERATIVO (Dashboard, Preventivi, Ordini, Campionature), RELAZIONI (Clienti, Prospect), ANALISI (Analytics). Menu monocromo: icone e contatori in `CREAM`, nessun ottone. In fondo: avatar + "Marco · Account e impostazioni", che apre Aggiorna, Cambia password, Esci e la versione.
- Via dalla sidebar: "+ Nuovo preventivo", "+ Nuovo ordine" (sono nella barra in alto), il blocco BUILD.
- **Barra in alto**: ricerca globale (con ⌘K), a destra "Nuovo preventivo" (secondario) e "Nuovo ordine" (principale).
- **Testata di pagina**: etichetta maiuscola sopra, `h1` serif sotto, azioni a destra.

## 7. Schermate

**Dashboard** → `tavole/Dashboard.html`. Saluto + data, fascia KPI (Fatturato anno, Da incassare, Confermati, Preventivi aperti), "Da fare" a sinistra, Incassi e Pipeline a destra. Stessi dati e calcoli di oggi.

**Ordini** → `tavole/Ordini.html`. Colonne: Cliente (nome + codice · data), Stato, Consegna (data + "tra N giorni"/ritardo), Totale, Incassato (barra + "€ X di € Y"), ⋯. Il cambio di stato resta possibile dal chip.

**Preventivi** (non disegnata, stesso pattern di Ordini). Oggi ogni riga ha 7 bottoni: diventano **Modifica** (secondario, visibile) + menu ⋯ con PDF, Trattativa, Trasforma in ordine, Standby, Perso, Elimina (in `ALERT`, con conferma). Schede Attivi/Standby/Persi come segmento.

**Editor ordine / Nuovo ordine / Nuovo preventivo** → `tavole/Ordine-editor.html`.
- Testata fissa: codice · data, nome cliente in serif, chip di stato cliccabile, referente · città; a destra Pezzi e Totale. Sopra: "← Ordini", stato di salvataggio, Scarica PDF, Modulo taglie, ⋯.
- Schede sottili con sottolineatura: Cliente e note · Articoli e prezzi · Taglie · Pagamenti · Consegne. Il cambio stato del "Riepilogo" passa al chip in testata; importi e situazione pagamenti sono già in tabella e nella colonna laterale; la lista consegne diventa la scheda Consegne. **Nessuna funzione va persa.**
- Articoli e prezzi: segmento modalità (Articolo singolo / Prezzo per kit), IVA e sconto come impostazioni compatte, kit in tabella (kit + articoli · prezzo netto e lordo · quantità · totale), IVA e totale nel piede. Click su una riga = la riga si apre in modifica con i campi di oggi (categoria, codice DUSP, descrizione, colore, linea, pz omaggio, note, duplica, rimuovi).
- Colonna laterale fissa: Pagamenti (barra + rate con pallino pieno/vuoto + condizioni) e Consegna.

**Clienti, Prospect, Campionature, Analytics** (non disegnate): stessi pattern. Fascia KPI in alto, segmento filtri, tabella o lista a righe, scheda dettaglio con testata come l'editor ordine. Badge tipo cliente (Anchor, Allied, Scout, club, Shop attivo) come chip neutri, senza colore pieno.

**Login**: sfondo `INK`, marchio centrato, card `SURFACE` raggio 16, bottone principale `BRASS`.

## 8. Telefono (app mobile `src/mobile/`)

Stessi token e regole. Barra schede in basso come oggi. Righe a lista invece di tabelle, bottoni 46–48px, input 16px minimo (la regola in `index.css` resta). Schede di dettaglio con la stessa testata dell'editor ordine, impilata.

## 9. Modulo taglie club (`/taglie/<token>`, `src/pages/ClientOrderForm.jsx`)

→ `tavole/Modulo-taglie-club.html`. Resta chiaro (si compila all'aperto). Inter + Cormorant come l'app. Ogni capo è una card bianca raggio 16 con nome, colore, stato "N di M" e barra di avanzamento; griglia taglie con caselle 46px, compilate evidenziate. Barra fissa in basso: pezzi inseriti e bottone "Rivedi e invia" (sfondo `#111D38`). Nessun prezzo, come oggi.

## 10. Accessibilità

Contrasto testo ≥ 4.5:1. Bottoni-icona con `aria-label`. Elementi cliccabili sono `<button>` o `<a>`, non `<div onClick>`. Focus sempre visibile.

## 11. Fuori perimetro — non toccare

- Logica, query Supabase, calcoli, stato React, rotte, API in `api/`.
- I PDF: `src/lib/pdfKit.js`, `src/lib/sizesPdf.js`, `src/utils/pdf*.js`. Hanno una grafica loro: si valutano a parte.
- Valori salvati nel database (es. `ORDER_STATUSES`): cambia solo come vengono mostrati.
- Testi e microcopy, salvo dove questo documento dice altrimenti.

## 12. Regole di lavoro

- Una fase = un branch (`redesign/fase-N…`), un push, un'anteprima Vercel. Merge solo dopo il controllo.
- `npm run build` e `npm test` devono passare prima del push.
- Alza la versione come dice `CLAUDE.md` (`npm version patch --no-git-tag-version`).
- Non aggiungere dipendenze (niente Tailwind o librerie UI): si lavora con `tokens.js` e stili come oggi.
- Se un caso non è coperto qui né nelle tavole, scegli la soluzione più sobria coerente con i pattern e segnalala nel riepilogo finale.
