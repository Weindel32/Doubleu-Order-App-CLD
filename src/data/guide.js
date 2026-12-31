// Guida dell'Order App, mostrata in Impostazioni. Un capitolo per area;
// ogni voce risponde a una domanda pratica. Quando cambia una funzione,
// si aggiorna qui la voce corrispondente: il testo e' la documentazione.
//
// Forma: { id, title, intro, items: [{ q, a: [paragrafi] }] }
// Un paragrafo che inizia con "- " e' una voce di elenco.

export const GUIDE = [
  {
    id: 'base',
    title: "Come è fatta l'app",
    intro: "Dove trovare le cose, come si salva e come si tiene aggiornata l'app.",
    items: [
      { q: 'Come mi muovo tra le sezioni?', a: [
        "Sul computer la barra a sinistra raccoglie le sezioni in tre gruppi: Operativo (Dashboard, Preventivi, Ordini, Campionature), Relazioni (Clienti, Prospect) e Analisi (Analytics). Nel gruppo Sistema c'è Impostazioni, con questa guida; in fondo trovi versione, tasto Aggiorna e account (dove c'è anche Impostazioni e guida).",
        "Sotto i 900 px di larghezza la barra resta a sole icone: il nome compare passandoci sopra.",
        "Sul telefono la barra in basso ha Home, Ordini, Preventivi, Clienti e Altro; in Altro ci sono Statistiche, Prospect, Campioni e Impostazioni e guida.",
      ] },
      { q: 'Come cerco un cliente, un prospect o un ordine?', a: [
        "Usa la ricerca in alto (Ctrl K, o ⌘K sul Mac). Cerca per nome o codice e raggruppa i risultati per tipo: un cliente o un prospect apre la sua scheda, un ordine si apre in modifica.",
      ] },
      { q: 'Come creo un preventivo o un ordine?', a: [
        "Con i pulsanti Nuovo preventivo e Nuovo ordine in alto a destra, oppure dalla scheda di un cliente (+ Preventivo, + Ordine), che compila già i dati del club.",
      ] },
      { q: 'Se chiudo per sbaglio perdo il lavoro?', a: [
        "No. Preventivi e ordini in compilazione vengono salvati come bozza sul dispositivo mentre scrivi. Riaprendo lo stesso documento l'app propone di ripristinare la bozza.",
        "In alto l'indicatore Salvato / Modifiche da salvare dice se hai qualcosa ancora da salvare. Uscendo con modifiche aperte l'app chiede se salvare.",
      ] },
      { q: "Come prendo l'ultima versione dell'app?", a: [
        "Premi Aggiorna: sul computer è in fondo alla barra a sinistra, accanto al numero di versione; sul telefono è l'icona in alto a destra. Dopo il ricaricamento un avviso dice se la versione è cambiata.",
        "Serve soprattutto nell'app installata (Dock del Mac, schermata Home del telefono), dove non c'è la barra del browser.",
      ] },
    ],
  },
  {
    id: 'dashboard',
    title: 'Dashboard: cosa fare oggi',
    intro: "Una lista unica delle cose da fare, dalla più urgente, con i numeri principali in alto.",
    items: [
      { q: 'Cosa compare nella lista Da fare?', a: [
        "Le voci sono in ordine di urgenza:",
        "- Credito scaduto: un ordine confermato con un pagamento oltre la scadenza, dal ritardo più lungo.",
        "- Consegna: un ordine vicino alla data di consegna (entro i giorni di alert dell'ordine, 7 se non indicati) o già in ritardo. Se sull'ordine c'è una nota sul ritardo, accanto ai giorni di ritardo compare la causa e passandoci sopra si legge la nota.",
        "- Richiesta del cliente / Taglie da applicare: il club ha inviato il modulo taglie o ha chiesto una modifica.",
        "- Taglie mancanti: articoli di un ordine ancora senza taglie.",
        "- Preventivo fermo: un preventivo attivo senza movimenti da almeno 7 giorni, da sollecitare.",
        "- Campionatura / Reso scaduto: campioni senza esito dopo 10 giorni, o con la data di rientro superata.",
        "Un clic sulla voce apre l'ordine, il preventivo, il modulo o l'invio a cui si riferisce.",
      ] },
      { q: 'Cosa sono i numeri in alto e a lato?', a: [
        "La fascia in alto ha quattro numeri: fatturato dell'anno, da incassare, ordini confermati e preventivi aperti. A lato trovi incassi e pipeline. Elenchi completi e grafici stanno nelle loro pagine: Ordini, Preventivi, Analytics.",
      ] },
    ],
  },
  {
    id: 'preventivi',
    title: 'Preventivi',
    intro: 'Dalla prima offerta alla conferma: trattativa, stati, margine e conversione in ordine.',
    items: [
      { q: 'Come si compila un preventivo?', a: [
        "In tre passi: Cliente e note, Articoli e prezzi, Taglie. Puoi prezzare a kit (un prezzo per kit, con quantità) o per singolo articolo. Sconti per ordine o per articolo e IVA si impostano negli articoli; con l'IVA attiva accanto al prezzo vedi anche il prezzo IVA inclusa.",
        "Il PDF del preventivo per il club si scarica da Scarica PDF.",
      ] },
      { q: 'Cos’è la trattativa?', a: [
        "Lo stato della negoziazione (Inviato, In trattativa, Accettato con condizioni) e quello che hai concordato: acconto, rate, omaggi e note. Si registra dopo il primo salvataggio, dalla card Trattativa del preventivo o da Trattativa… nel menu della riga.",
        "Le condizioni di pagamento finiscono nel PDF per il club senza importi; gli omaggi restano interni. Se arrivano dall'Analisi ordine del Kit Builder lo vedi indicato, e restano modificabili.",
      ] },
      { q: 'Cosa vuol dire Standby e Perso?', a: [
        "Standby: il preventivo è in pausa, non conta tra gli attivi e non compare come fermo. Perso: si chiude scegliendo il motivo (Prezzo, Tempi di consegna, Cliente non risponde, Scelto altro fornitore, Budget annullato, Altro).",
        "Entrambi si annullano dal menu della riga: Riattiva per lo standby, Ripristina per il perso. In Preventivi le schede Attivi, Standby e Persi li separano.",
      ] },
      { q: 'Come diventa un ordine?', a: [
        "Dal menu della riga in Preventivi: Trasforma in ordine. L'ordine mantiene codice, articoli e prezzi e si apre per completare pagamenti, taglie e consegna.",
      ] },
      { q: 'Da dove arriva il margine del preventivo?', a: [
        "Dal Kit Builder: se un kit è collegato a questo preventivo, nel riepilogo compaiono il margine e la data dell'ultimo calcolo. L'Order App non ricalcola niente: mostra quello che il Kit Builder ha salvato. Vedi il capitolo Margine da Kit Builder.",
      ] },
    ],
  },
  {
    id: 'ordini',
    title: 'Ordini',
    intro: 'Compilazione, stati, documenti, consegne e riordini.',
    items: [
      { q: 'Quali sono i passi di un ordine?', a: [
        "Cinque schede: Cliente e note, Articoli e prezzi, Taglie, Pagamenti, Consegne. Nella colonna a destra trovi sempre criticità del club, margine, pagamenti e consegna.",
      ] },
      { q: 'Come cambio lo stato?', a: [
        "Gli stati sono Confermato, In produzione, Consegna parziale, Consegnato e Annullato. Si cambiano dal menu della riga in Ordini (Cambia stato) o dentro l'ordine.",
        "Per spedito e consegnato l'app chiede le date reali, proponendo oggi: spesso si aggiorna a posteriori, e le date contano per scadenze e statistiche. Annullando si indica il motivo.",
        "Se il club ha una criticità di gravità Alta ancora aperta, alla conferma compare un avviso prima di procedere.",
      ] },
      { q: 'Quali filtri ci sono in Ordini?', a: [
        "Attivi (predefinito): gli ordini ancora da consegnare del tutto, cioè confermati, in produzione e consegnati in parte. Poi un filtro per ogni stato, Da incassare e Tutti. Accanto a ogni filtro c'è quanti ordini contiene.",
      ] },
      { q: 'Quali documenti posso generare?', a: [
        "Da Scarica PDF dentro l'ordine o dal menu della riga; dal telefono, nella sezione Documenti dell'ordine:",
        "- Conferma ordine: l'ordine con i prezzi, per il club.",
        "- Scheda produzione: articoli e taglie per il laboratorio, senza prezzi.",
        "- Riepilogo ordine: articoli e taglie senza prezzi, da far confermare al club.",
        "- Esporta taglie (CSV).",
        "- Bolla di consegna: per le consegne parziali (vedi sotto).",
      ] },
      { q: 'Come gestisco una consegna in più volte?', a: [
        "Con Bolla di consegna scegli gli articoli che partono: generarla registra la spedizione sull'ordine e segna spediti quegli articoli. La volta dopo vengono proposti solo quelli rimasti. Ogni bolla si può riscaricare identica o annullare se registrata per errore.",
      ] },
      { q: 'Come segno che un ritardo non dipende da noi?', a: [
        "Nella scheda Consegne dell'ordine, sotto le date: scegli a chi è dovuto il ritardo (Cliente, Produzione o Fornitore), aggiungi se serve una riga di nota e salva. L'ordine resta tra gli avvisi della Dashboard, con la causa in evidenza. È una nota interna: non finisce nei documenti per il club.",
        "In Analytics la voce Senza ritardi cliente mostra la puntualità media escludendo gli ordini consegnati in ritardo per causa del cliente, accanto al dato complessivo. I ritardi di produzione e fornitore restano nel conto.",
      ] },
      { q: 'Come funzionano i tempi di produzione?', a: [
        "Si contano i giorni lavorativi (lunedì–venerdì, festività escluse) dall'arrivo delle taglie del club: con taglie ricevute da lunedì a mercoledì si parte il giorno lavorativo dopo, da giovedì il lunedì successivo. Se non indichi i giorni, l'app ne usa 30. L'inizio si può anche fissare a mano.",
      ] },
      { q: 'Come rifaccio un ordine già fatto?', a: [
        "Riordina, dal menu della riga: crea un nuovo ordine con gli stessi articoli, colori, personalizzazioni e prezzi (da riconfermare), con quantità e taglie da zero.",
      ] },
    ],
  },
  {
    id: 'taglie',
    title: 'Modulo taglie del club',
    intro: 'Il link che il club compila dal telefono, senza accesso e senza prezzi.',
    items: [
      { q: 'Come lo mando?', a: [
        "Dentro l'ordine: Modulo taglie (disponibile dopo il primo salvataggio). Puoi vedere l'Anteprima di quello che vedrà il club, poi inviarlo con WhatsApp, via email o con Condividi…; il controllo prima dell'invio riassume cosa riceverà il club.",
        "Il club vede solo gli articoli e le taglie: nessun prezzo, nessun dato interno. Può correggere fino a quando l'ordine passa In produzione.",
      ] },
      { q: 'Come so se il club lo ha aperto?', a: [
        "Nel modulo vedi l'ultimo invio e cosa sta facendo il club: mai aperto, aperto senza scrivere, in compilazione, fermo, inviato.",
      ] },
      { q: 'Le taglie inviate finiscono subito nell’ordine?', a: [
        "No. Restano nel modulo, affiancate a quelle dell'ordine, finché non le applichi tu con un clic: niente va in produzione senza un tuo controllo. Se il club chiede una modifica la vedi come Richiesta del cliente e la segni come gestita.",
        "Il link si può revocare o riaprire al club.",
      ] },
    ],
  },
  {
    id: 'pagamenti',
    title: 'Pagamenti e incassi',
    intro: 'Rate, scadenze che si spostano con la consegna, incassi e affidabilità del club.',
    items: [
      { q: 'Come inserisco le rate?', a: [
        "Nella scheda Pagamenti dell'ordine: acconto, rate e saldo con importo, metodo, scadenza e numero fattura. Se il cliente ha condizioni di pagamento salvate, o la trattativa ne ha concordate, Applica condizioni crea le rate in un clic.",
      ] },
      { q: 'Come scade una rata?', a: [
        "Tre modi:",
        "- Data fissa: la data che scrivi.",
        "- Alla consegna: la consegna reale più gli eventuali giorni (es. saldo a 30 giorni). Se consegni prima o dopo, la scadenza si sposta da sola.",
        "- Alla conferma ordine: la conferma più gli eventuali giorni, per chi paga in anticipo.",
        "Finché l'ordine non è consegnato, la scadenza legata alla consegna è una stima.",
      ] },
      { q: 'Come segno un incasso?', a: [
        "Dal pagamento (Segna come incassato) o da Segna incasso… nel menu della riga in Ordini, indicando la data di incasso. Dal telefono: apri l'ordine, sezione Pagamenti, Segna incassato, con data reale e numero di fattura; Togli incasso lo annulla. In Ordini il filtro Da incassare mostra gli ordini con importi aperti.",
      ] },
      { q: 'Cos’è il rating pagamenti del cliente?', a: [
        "Si calcola dagli incassi reali, non si scrive a mano: Puntuale, Ritardi lievi (fino a 10 giorni), Ritardi sistematici (fino a 30), Ritardi gravi (oltre), Da valutare finché gli incassi sono troppo pochi. È nella scheda cliente, insieme a ritardo tipico, ritardo peggiore e scaduto.",
      ] },
    ],
  },
  {
    id: 'clienti',
    title: 'Clienti',
    intro: 'La scheda unica del club: dati, condizioni, storico, numeri e andamento.',
    items: [
      { q: 'Cosa sono Anchor, Allied e Scout?', a: [
        "Il tipo di cliente in base al fatturato degli ordini confermati: Anchor da 4.000 €, Allied da 1.000 €, Scout sotto. Si aggiorna da solo.",
      ] },
      { q: 'Cosa c’è nella scheda cliente?', a: [
        "- Anagrafica e interruttore Shop online attivo.",
        "- Condizioni di pagamento: acconto e saldo concordati, che precompilano le rate dei nuovi ordini.",
        "- Criticità del club (vedi capitolo).",
        "- Storico commerciale: tutti gli ordini e preventivi, con stato, importo e margine da Kit Builder quando c'è.",
        "- Campionature inviate, investito e da rientrare.",
        "- Attivo sul cliente: cosa c'è in corso per il club in Production Sheet, Kit Builder e Design Sheet, con il link per aprirlo.",
        "- A lato: rating pagamenti, numeri (fatturato istituzionale e soci/shop, pezzi, campioni) e Andamento.",
      ] },
      { q: 'Cosa mostra Andamento?', a: [
        "Fatturato per anno (gli anni senza ordini restano visibili), ritmo dei riordini e modelli più ordinati.",
        "Il ritmo si stima da tre ordini in su: dice ogni quanto riordina il club, quando è atteso il prossimo ordine e avvisa quando è oltre il suo ritmo: buon momento per sentirlo.",
      ] },
      { q: 'Un ordine non compare nella scheda del cliente: perché?', a: [
        "Gli ordini si collegano al cliente; quelli non collegati vengono attribuiti per nome. Se il nome è scritto diversamente, nella scheda trovi la sezione per collegarli (Collega).",
      ] },
    ],
  },
  {
    id: 'criticita',
    title: 'Criticità del club',
    intro: 'Note interne su problemi di prodotto o di relazione, che ricompaiono dove servono.',
    items: [
      { q: 'Come segnalo una criticità?', a: [
        "Dalla scheda cliente (+ Segnala) o da Segnala criticità… nel menu della riga di un ordine o preventivo. Scegli l'area, la gravità (Bassa, Media, Alta), a cosa si riferisce, una nota e, quando c'è, la soluzione adottata.",
        "Aree di prodotto: Vestibilità / taglie, Materiali / tessuto, Qualità / difetti, Stampe / ricami / grafica. Aree di relazione: Pagamenti lenti, Modifiche continue, Taglie consegnate in ritardo, Tempi stretti, Referente instabile, Più interlocutori decidono, Pressione sul prezzo, Consegna / spedizione, Altro.",
      ] },
      { q: 'A cosa serve indicare il modello?', a: [
        "Una criticità di prodotto può riguardare un modello (codice SP), una categoria o tutto il club. Quando quel modello o quella categoria torna in un nuovo ordine o preventivo, la criticità ricompare nella colonna laterale, anche se è stata risolta: con la soluzione che hai usato.",
      ] },
      { q: 'Dove compaiono e chi le vede?', a: [
        "Nella scheda cliente, nella colonna laterale di ordini e preventivi e come pallino nella lista Clienti. Le criticità di relazione compaiono negli ordini solo se aperte e almeno di gravità Media. Sono note interne: non finiscono mai nei documenti per il club.",
      ] },
    ],
  },
  {
    id: 'margine',
    title: 'Margine da Kit Builder',
    intro: "Il margine calcolato in Kit Builder, mostrato nell'Order App senza ricalcoli.",
    items: [
      { q: 'Dove lo vedo?', a: [
        "Nella colonna laterale dell'ordine (card Margine), nel riepilogo del preventivo, nello storico della scheda cliente e, sul telefono, nella sezione Margine del dettaglio ordine e preventivo.",
      ] },
      { q: 'Come si calcola?', a: [
        "Il Kit Builder salva con ogni kit ricavo netto, costi, utile e margine; per gli ordini anche il consuntivo. L'Order App somma i kit collegati allo stesso ordine: margine = utile totale ÷ ricavo netto totale. Consuntivo solo se tutti i kit lo hanno.",
      ] },
      { q: 'Perché un ordine non mostra il margine?', a: [
        "- Nessun kit del Kit Builder è collegato a quell'ordine o preventivo: il collegamento si fa nel Kit Builder.",
        "- Il kit è stato modificato e non ancora risalvato: il margine torna al prossimo salvataggio, oppure alla prossima apertura del Kit Builder.",
        "- Parziale, n kit su m: solo alcuni kit collegati hanno il margine.",
      ] },
    ],
  },
  {
    id: 'prospect',
    title: 'Prospect',
    intro: 'Club da acquisire, ambassador e referral, con il prossimo passo sempre in vista.',
    items: [
      { q: 'Che tipi di contatto ci sono?', a: [
        "Club (potenziali clienti), Ambassador e Referral (chi segnala club). Per i club conta lo stage: Contatto, Sample, Negoziazione, Won, Lost; per ambassador e referral i club che hanno presentato.",
        "Il canale di origine (web, referral, IA, …) alimenta le statistiche su da dove arrivano i contatti.",
      ] },
      { q: 'Come tengo traccia delle attività?', a: [
        "Ogni prospect ha un registro: attività fatte (con direzione ed esito) e passi da fare con scadenza. Il prossimo passo è il più vicino tra quelli da fare e ha il suo promemoria su Todoist; segnandolo fatto si chiude anche su Todoist.",
      ] },
      { q: 'Cosa sono le richieste dal sito?', a: [
        "Le richieste del modulo contatti di doubleutennis.com non entrano da sole in pipeline: Converti crea il prospect con canale web e il messaggio come prima attività, Archivia la toglie dalla vista. Se esiste già un prospect per lo stesso club conviene collegarla a quello.",
      ] },
      { q: 'Cosa vuol dire ibernare un prospect?', a: [
        "Un club che si ferma si invia a Prospect Finder, che ne segue la relazione nel tempo. Esce dalla pipeline attiva e resta visibile nel filtro Ibernati; si può riattivare.",
      ] },
    ],
  },
  {
    id: 'campionature',
    title: 'Campionature',
    intro: 'Campioni inviati a clienti e prospect, con esito per ogni articolo.',
    items: [
      { q: 'Come registro un invio?', a: [
        "Da Campionature, o da + Campioni nella scheda cliente o prospect. Indichi destinatario, data, motivo (Valutazione, Set misure, Fiera / Evento, Promozione), corriere e costi, e gli articoli con quantità e costo.",
        "Omaggio indica la merce regalata: non rientra e non si fattura. I set misure rientrano sempre.",
      ] },
      { q: 'Come segno l’esito?', a: [
        "Ogni articolo ha il suo esito, perché nello stesso invio possono andare in modo diverso: In attesa, Feedback positivo, Feedback negativo, Preventivo emesso, Ordine acquisito. Segna rientrato chiude i campioni tornati; anche inserire la data in Rientrato il spunta tutti gli articoli. Se è tornata solo una parte, spunta i singoli articoli.",
      ] },
      { q: 'Quando l’app mi ricorda di sollecitare?', a: [
        "Quando un articolo è ancora senza risposta 10 giorni dopo la consegna (o la spedizione), e quando è superata la data di rientro prevista. I solleciti compaiono nella Dashboard e su Todoist.",
      ] },
    ],
  },
  {
    id: 'analytics',
    title: 'Analytics',
    intro: "I numeri dell'attività, per anno.",
    items: [
      { q: 'Che differenza c’è tra valore ordini, ricavi e incassato?', a: [
        "- Valore ordini: il totale degli ordini confermati, IVA e spedizione comprese.",
        "- Ricavi al netto IVA: imponibile più spedizione, senza IVA.",
        "- Incassato: i pagamenti ricevuti, contati nell'anno in cui sono arrivati, non in quello dell'ordine.",
      ] },
      { q: 'Posso avere un report in PDF?', a: [
        "In alto a destra in Analytics scegli l'anno e premi Report PDF: due pagine con fatturato e confronto con l'anno prima, incassato e da incassare, primi club, consegne, preventivi e pezzi per categoria. Nella pagina i numeri sono su tutti gli anni, nel report solo su quello scelto.",
        "Il report riporta anche il margine lordo dell'anno e dei primi club, dai consuntivi del Production Sheet: conta solo gli ordini con spese registrate, e la copertura dice quanto pesano sul netto dell'anno. Finché ci sono consuntivi aperti il margine è provvisorio.",
        "Per i dati riga per riga usa Esporta CSV in Ordini: totale, pagato, atteso (rate pianificate) e da pianificare di ogni ordine.",
      ] },
      { q: 'Cosa trovo nelle altre sezioni?', a: [
        "Consegne e pagamenti (puntualità e comportamento di pagamento), Commerciale (preventivi, conversione, prospect e canali), Campionature (investito, regalato, esiti), Produzione (pezzi per categoria, linea, referenza e stato, omaggi) e Ordini annullati, esclusi da fatturato e pezzi.",
      ] },
    ],
  },
  {
    id: 'collegamenti',
    title: 'Collegamenti con le altre app',
    intro: "Cosa l'Order App legge dalle altre app DOUBLEU e cosa manda fuori.",
    items: [
      { q: 'Con quali app parla?', a: [
        "- Kit Builder: margine dei kit collegati, kit in corso per il club, condizioni della trattativa importate.",
        "- Production Sheet: schede di produzione del club e dei suoi ordini (in Attivo sul cliente).",
        "- Design Sheet: schede design da approvare o approvate.",
        "- Prospect Finder: riceve i prospect ibernati.",
        "- Todoist: promemoria del prossimo passo dei prospect e follow-up delle campionature.",
        "Le letture da Kit Builder, Production Sheet e Design Sheet sono in sola lettura: dall'Order App non si modifica niente nelle altre app.",
      ] },
      { q: 'Posso consultare l’app da Claude?', a: [
        "Sì, con il connettore Order App: in chat puoi chiedere panoramica, scadenze, ordini, preventivi aperti e schede cliente, con gli stessi numeri dell'app. L'unica scrittura possibile da lì è un nuovo invio campioni, sempre dopo un'anteprima e la tua conferma.",
      ] },
    ],
  },
]

// Testo di una voce in minuscolo, per la ricerca.
export const itemText = (ch, it) => [ch.title, it.q, ...it.a].join(' ').toLowerCase()
