// Scadenze e ritardi di pagamento.
//
// Un pagamento ha due modi di scadere:
//  - 'fissa'    → la scadenza e' la data digitata a mano (campo date)
//  - 'consegna' → la scadenza e' ancorata alla consegna reale dell'ordine,
//                 piu' un eventuale offset in giorni (saldo a 30gg ecc.)
//  - 'ordine'   → la scadenza e' ancorata alla conferma dell'ordine, piu' un
//                 eventuale offset: i clienti che pagano in anticipo
//
// L'ancoraggio serve perche' la consegna si sposta: se il saldo e' "alla
// consegna" e spedisci con quattro giorni di anticipo, il credito scade
// quattro giorni prima — senza che nessuno debba riscrivere la data.
//
// Finche' l'ordine non e' consegnato la scadenza ancorata resta una stima,
// calcolata sulla consegna prevista: e' segnalata con estimated:true e non
// produce mai un ritardo, perche' un credito non puo' essere scaduto se la
// merce non e' ancora partita.

const DAY = 86400000

// Parsing locale di gg/mm/aaaa: payments.js non importa helpers.js perche'
// e' helpers a dipendere da qui (overduePayments), e un ciclo fra i due
// moduli sarebbe fragile da mantenere.
const parseDate = (str) => {
  if (!str) return null
  const [d, m, y] = String(str).split('/')
  if (!d || !m || !y) return null
  const date = new Date(+y, +m - 1, +d)
  return isNaN(date) ? null : date
}

export const startOfDay = (d) => {
  if (!d) return null
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

const addDays = (date, days) => {
  if (!date) return null
  const x = new Date(date)
  x.setDate(x.getDate() + (parseInt(days) || 0))
  return x
}

export const formatItalian = (date) =>
  date ? `${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')}/${date.getFullYear()}` : ''

// Scadenza effettiva di un pagamento.
// → { date: Date|null, estimated: boolean }
export function paymentDue(order, payment) {
  if (!payment) return { date: null, estimated: false }
  if (payment.dueMode === 'ordine') {
    // La data dell'ordine esiste sempre: nessuna stima da fare.
    const ordered = startOfDay(parseDate(order?.date))
    return { date: ordered ? addDays(ordered, payment.dueOffsetDays) : null, estimated: false }
  }
  if (payment.dueMode === 'consegna') {
    const real = startOfDay(parseDate(order?.actualDeliveryDate))
    if (real) return { date: addDays(real, payment.dueOffsetDays), estimated: false }
    const planned = startOfDay(parseDate(order?.deliveryDate))
    if (planned) return { date: addDays(planned, payment.dueOffsetDays), estimated: true }
    return { date: null, estimated: true }
  }
  return { date: startOfDay(parseDate(payment.date)), estimated: false }
}

// Ordine con un incasso segnato o tolto: rispecchia quello che
// quickTogglePayment scrive nel database. Fattura vuota = resta il numero gia'
// registrato, e togliere l'incasso non lo cancella.
export function applyPaymentToggle(order, paymentId, paid, paidDate = null, invoice = '') {
  const inv = (invoice || '').trim()
  return { ...order, payments: (order.payments || []).map(p => p.id !== paymentId ? p : {
    ...p, paid, paidDate: paid ? paidDate : null, paidDateVerified: true,
    invoiceNumber: paid && inv ? inv : p.invoiceNumber,
  }) }
}

// Giorni di ritardo di un singolo pagamento.
// Positivo = in ritardo, negativo = in anticipo, 0 = puntuale, null = non
// calcolabile (manca la scadenza, o e' una stima su ordine non consegnato).
// Per un pagamento gia' incassato misura il ritardo storico (paidDate vs
// scadenza); per uno aperto misura quanto e' scaduto a oggi.
export function paymentDelay(order, payment, today = new Date()) {
  const { date: due, estimated } = paymentDue(order, payment)
  if (!due) return null
  if (payment.paid) {
    const paidOn = startOfDay(parseDate(payment.paidDate))
    if (!paidOn) return null
    return Math.round((paidOn - due) / DAY)
  }
  if (estimated) return null
  return Math.round((startOfDay(today) - due) / DAY)
}

// Riepilogo dei crediti scaduti di un ordine.
// → { amount, days, count } — days e' il ritardo del credito piu' vecchio.
export function overdueSummary(order, today = new Date()) {
  const open = (order?.payments || []).filter(p => !p.paid)
  let amount = 0, days = 0, count = 0
  for (const p of open) {
    const delay = paymentDelay(order, p, today)
    if (delay === null || delay <= 0) continue
    amount += parseFloat(p.amount) || 0
    count  += 1
    if (delay > days) days = delay
  }
  return { amount, days, count }
}

// Numero minimo di incassi verificati sotto il quale non si esprime un
// giudizio sul cliente: uno o due pagamenti sono un aneddoto, non un
// comportamento.
export const MIN_INCASSI_PER_GIUDIZIO = 3

// Oltre questa distanza dalla data dell'ordine una scadenza non e' plausibile:
// e' quasi sempre un anno digitato male.
//
// Un anno, non due: il refuso piu' comune non e' il 2016 al posto del 2026, ma
// l'anno successivo — scrivendo a dicembre si datano le scadenze all'anno che
// sta per iniziare. Una soglia di due anni lasciava passare proprio quello, che
// e' il caso frequente. Le dilazioni oltre dodici mesi sono rare, e comunque
// l'avviso non blocca nulla: segnala e basta.
const MAX_GIORNI_SCADENZA = 365

// Una scadenza incoerente con la data dell'ordine va segnalata, non calcolata:
// un solo "20/04/2016" al posto di "20/04/2026" vale 3654 giorni di ritardo e
// travolge qualsiasi statistica gli si costruisca sopra.
export function isSuspectDueDate(order, payment) {
  const { date: due } = paymentDue(order, payment)
  const ordered = startOfDay(parseDate(order?.date))
  if (!due || !ordered) return false
  const diff = Math.round((due - ordered) / DAY)
  return diff < 0 || diff >= MAX_GIORNI_SCADENZA
}

export const PAYER_LEVELS = {
  sconosciuto:  { label: 'Da valutare',          rank: 0 },
  puntuale:     { label: 'Puntuale',             rank: 1 },
  lieve:        { label: 'Ritardi lievi',        rank: 2 },
  sistematico:  { label: 'Ritardi sistematici',  rank: 3 },
  critico:      { label: 'Ritardi gravi',        rank: 4 },
}

const levelFor = (value) => {
  if (value === null || value === undefined) return 'sconosciuto'
  if (value <= 0)  return 'puntuale'
  if (value <= 10) return 'lieve'
  if (value <= 30) return 'sistematico'
  return 'critico'
}

// Mediana, non media: su cinque o sei incassi un singolo valore anomalo
// sposta la media di centinaia di giorni e riscrive la storia di un cliente.
// Un club che ha pagato una volta con sei mesi di ritardo e per il resto
// sempre puntuale resterebbe marchiato per anni.
const median = (values) => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

// Profilo pagatore calcolato su un insieme di ordini (tipicamente quelli di un
// cliente). Un cliente si giudica da come ha pagato, non da quanto deve adesso:
// per questo lo storico e l'esposizione aperta restano due misure separate.
//
// Contano solo gli incassi con data REGISTRATA (paidDateVerified): quelli
// ereditati dalla migrazione hanno per costruzione ritardo zero e farebbero
// apparire puntuali clienti di cui non sappiamo nulla. Restano contati a parte
// come `unverified`, per poterlo dire in chiaro invece di tacerlo.
//
// Le rate con una scadenza incoerente restano fuori dal calcolo e si contano
// come `suspect`: sono errori di digitazione da correggere, non comportamenti
// da misurare. Dichiararli e' meglio che scartarli in silenzio, altrimenti il
// refuso resta li' per sempre.
export function paymentProfile(orders, today = new Date()) {
  const delays = []
  let unverified = 0, suspect = 0, openAmount = 0, openDays = 0
  for (const o of (orders || [])) {
    for (const p of (o.payments || [])) {
      if (isSuspectDueDate(o, p)) { suspect += 1; continue }
      const delay = paymentDelay(o, p, today)
      if (delay === null) continue
      if (p.paid) {
        if (p.paidDateVerified === false) unverified += 1
        else delays.push(delay)
      } else if (delay > 0) {
        openAmount += parseFloat(p.amount) || 0
        if (delay > openDays) openDays = delay
      }
    }
  }
  const count  = delays.length
  const enough = count >= MIN_INCASSI_PER_GIUDIZIO
  const typical = enough ? median(delays) : null
  return {
    count,
    unverified,
    suspect,
    // `typical` e' la mediana dei ritardi: il comportamento abituale, non la
    // media, che un solo valore fuori scala rende inservibile.
    typical,
    worst: enough ? Math.max(...delays) : null,
    openAmount,
    openDays,
    level: levelFor(typical),
    hasOverdue: openAmount > 0,
  }
}

// Stessa misura, un cliente per riga, per la vista Analytics.
export function clientPaymentDelays(orders, today = new Date()) {
  const byClient = {}
  for (const o of (orders || [])) (byClient[o.client] ||= []).push(o)
  return Object.entries(byClient)
    .map(([name, os]) => ({ name, ...paymentProfile(os, today) }))
    .filter(r => r.count > 0 || r.unverified > 0 || r.suspect > 0 || r.openAmount > 0)
    .sort((a, b) => (b.openDays - a.openDays) || ((b.typical ?? -999) - (a.typical ?? -999)))
}

// Divide un importo in n tranche senza perdere centesimi: le prime sono
// arrotondate al centesimo, l'ultima assorbe il resto. Su 737,50 in 3 non
// esiste una divisione esatta, e tre volte 245,83 lascerebbero un centesimo
// scoperto.
export function splitAmount(total, parts) {
  const cents = Math.round((parseFloat(total) || 0) * 100)
  const n = Math.max(1, parseInt(parts) || 1)
  const base = Math.floor(cents / n)
  const out = Array(n).fill(base)
  out[n - 1] = cents - base * (n - 1)
  return out.map(c => c / 100)
}

// Spezza una rata in n tranche a date fisse, scalate di `everyDays` giorni a
// partire da `firstDateISO`. Le tranche intermedie diventano di tipo
// 'intermedio', l'ultima eredita il tipo della rata originale (di norma il
// saldo), cosi' resta riconoscibile quale chiude l'ordine.
export function splitPayment(payment, { parts, firstDateISO, everyDays = 30 }) {
  const n = Math.max(2, parseInt(parts) || 2)
  const amounts = splitAmount(payment.amount, n)
  const start = firstDateISO ? new Date(`${firstDateISO}T00:00:00`) : new Date()
  const now = Date.now()
  return amounts.map((amount, i) => ({
    ...payment,
    id: `p${now + i}`,
    amount,
    type: i === n - 1 ? (payment.type || 'saldo') : 'intermedio',
    // Date fisse: una dilazione si concorda a calendario, non si sposta con
    // la consegna come fa un saldo ancorato.
    dueMode: 'fissa',
    dueOffsetDays: 0,
    date: formatItalian(addDays(start, i * (parseInt(everyDays) || 30))),
    paid: false,
    paidDate: null,
    paidDateVerified: true,
    note: payment.note || `Rata ${i + 1} di ${n}`,
  }))
}

// ─── Condizioni concordate vs ordine reale ───────────────────────────────────

// Percentuale di acconto effettiva di un ordine, sul totale delle sue rate.
// null quando non ci sono rate: un ordine senza pagamenti non "deroga", e' solo
// incompleto.
export function depositPercentOf(payments) {
  const rows = payments || []
  const total = rows.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0)
  if (!(total > 0)) return null
  const deposit = rows
    .filter(p => p.type === 'acconto')
    .reduce((s, p) => s + (parseFloat(p.amount) || 0), 0)
  return Math.round(deposit / total * 100)
}

// Confronta le rate di un ordine con le condizioni concordate col cliente.
// → null quando non c'e' niente da dire; altrimenti { expected, actual, reason }.
//
// Sotto la soglia di importo concordata l'acconto non si chiede, quindi non
// c'e' nessuna deroga da segnalare: un avviso che scatta su ogni ordine da
// venti euro e' un avviso che si smette di leggere.
export function depositDeviation(terms, payments, orderTotal, tolerance = 5) {
  if (!terms) return null
  const expected = Number(terms.payment_deposit_percent)
  if (!(expected > 0)) return null

  const soglia = Number(terms.payment_deposit_min_amount)
  if (soglia > 0 && (parseFloat(orderTotal) || 0) < soglia) return null

  const actual = depositPercentOf(payments)
  if (actual === null) return null
  if (Math.abs(actual - expected) <= tolerance) return null

  return {
    expected,
    actual,
    reason: actual === 0 ? 'nessun acconto' : actual < expected ? 'acconto inferiore' : 'acconto superiore',
  }
}

// ─── Fatture ─────────────────────────────────────────────────────────────────

// Numeri fattura distinti di un ordine, nell'ordine delle scadenze: acconto,
// saldo e rate si fatturano spesso separatamente. Gli ordini registrati prima
// della fattura per pagamento ricadono sul vecchio numero unico dell'ordine.
export function orderInvoices(order) {
  const when = p => paymentDue(order, p).date?.getTime() ?? Infinity
  const seen = new Set()
  const list = []
  for (const p of [...(order?.payments || [])].sort((a, b) => when(a) - when(b))) {
    const n = (p.invoiceNumber || '').trim()
    if (n && !seen.has(n)) { seen.add(n); list.push(n) }
  }
  if (!list.length && (order?.invoiceNumber || '').trim()) list.push(order.invoiceNumber.trim())
  return list
}

// ─── Modalita' di pagamento ──────────────────────────────────────────────────

// Tre schemi pronti che generano tutte le rate di un ordine in un colpo solo:
//  - 'ordine'  → saldo all'ordine: una rata unica del 100%, ancorata alla
//                conferma (la data dell'ordine esiste sempre)
//  - 'rate'    → l'intero importo in N rate a date fisse
//  - 'acconto' → acconto (in % o in €) alla conferma, residuo in N rate
//
// La bozza che esce da qui si mostra in anteprima e si ritocca a mano (importo
// e data di ogni rata) prima di confermarla: le date proposte sono un punto di
// partenza, non un vincolo. Le rate sono a data fissa perche' una dilazione si
// concorda a calendario, come in splitPayment.
export const PLAN_SCHEMES = {
  ordine:  'Saldo all’ordine',
  rate:    'Rateizzato',
  acconto: 'Acconto + rate',
}

// Quando ci sono gia' incassi gli schemi sopra non si applicano (rigenerano
// tutte le rate): resta solo questo, che lascia intatto quanto incassato e
// rateizza quello che manca. Le rate partono da oggi, non dalla data
// dell'ordine, che a quel punto e' spesso di mesi prima.
export const RESIDUAL_SCHEME = { residuo: 'Rateizza il residuo' }

const round2 = (v) => Math.round((parseFloat(v) || 0) * 100) / 100

// → [{ type, amount, dueMode, date: Date|null }]
export function planDraft({ scheme, total, startDate, depositMode = 'pct', depositValue = 0, parts = 3, everyDays = 30 }) {
  const tot = round2(total)
  if (!(tot > 0)) return []
  const start = startOfDay(startDate || new Date())
  if (scheme === 'ordine') return [{ type: 'saldo', amount: tot, dueMode: 'ordine', date: start }]

  const rows = []
  let residuo = tot
  if (scheme === 'acconto') {
    const v = parseFloat(depositValue) || 0
    const dep = round2(depositMode === 'eur' ? v : tot * v / 100)
    if (dep > 0 && dep < tot) {
      rows.push({ type: 'acconto', amount: dep, dueMode: 'ordine', date: start })
      residuo = round2(tot - dep)
    }
  }
  // 'rate' e 'residuo' si calcolano allo stesso modo: cambia solo il totale
  // (il residuo da incassare) e la data di partenza, che passa il chiamante.
  const n = Math.max(1, parseInt(parts) || 1)
  const step = parseInt(everyDays) || 30
  splitAmount(residuo, n).forEach((amount, i) => rows.push({
    type: i === n - 1 ? 'saldo' : 'intermedio',
    amount,
    dueMode: 'fissa',
    date: addDays(start, (i + 1) * step),
  }))
  return rows
}

// Controlli prima di confermare: le rate devono coprire esattamente il totale
// e ognuna deve avere importo positivo e data.
// → null se va bene, altrimenti il messaggio da mostrare.
export function planProblem(draft, total) {
  if (!draft.length) return 'Nessuna rata da generare.'
  if (draft.some(r => !(parseFloat(r.amount) > 0))) return 'Ogni rata deve avere un importo maggiore di zero.'
  if (draft.some(r => !r.date)) return 'Ogni rata deve avere una data.'
  const sum = draft.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0)
  const diff = round2(round2(total) - sum)
  if (Math.abs(diff) >= 0.01) {
    const eur = Math.abs(diff).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return diff > 0 ? `Mancano € ${eur} per arrivare al totale.` : `Le rate superano il totale di € ${eur}.`
  }
  return null
}

// Bozza confermata → righe pagamento. Le rate a scadenza fissa portano la
// data scritta; quelle ancorate all'ordine la portano comunque, per Doubleu
// Finance che legge il campo date direttamente.
export function planToPayments(draft, now = Date.now()) {
  const rate = draft.filter(r => r.type !== 'acconto')
  const multi = rate.length > 1
  let k = 0
  return draft.map((r, i) => {
    const isRata = r.type !== 'acconto'
    if (isRata) k += 1
    return {
      id: `p${now + i}`,
      type: r.type,
      amount: round2(r.amount),
      method: 'Bonifico',
      note: r.type === 'acconto' ? 'Acconto'
        : multi ? `Rata ${k} di ${rate.length}`
        : r.dueMode === 'ordine' ? 'Saldo all’ordine' : '',
      paid: false,
      paidDate: null,
      paidDateVerified: true,
      dueMode: r.dueMode,
      dueOffsetDays: 0,
      date: formatItalian(r.date),
      invoiceNumber: '',
    }
  })
}

// ─── Condizioni del cliente → rate ───────────────────────────────────────────

// Rate di un ordine generate dalle condizioni concordate in anagrafica:
// acconto (sopra la soglia d'importo), poi il saldo, in un'unica soluzione o
// in N rate ogni X giorni. Le rate del saldo restano ancorate come il saldo
// (alla consegna o all'ordine + giorni), cosi' seguono la consegna reale.
// Le date delle rate ancorate le completa il chiamante, che conosce l'ordine.
export function paymentsFromClientTerms(terms, total, { todayDisplay, now = Date.now() } = {}) {
  if (!terms || !(total > 0)) return []
  const min = Number(terms.payment_deposit_min_amount) || 0
  const depPct = !min || total >= min ? (Number(terms.payment_deposit_percent) || 0) : 0
  const mode = terms.payment_balance_due_mode || 'consegna'
  const offset = parseInt(terms.payment_balance_offset_days) || 0
  const n = Math.max(1, parseInt(terms.payment_installments) || 1)
  const every = parseInt(terms.payment_installment_every_days) || 30
  const rows = []
  let residuo = round2(total)
  if (depPct > 0) {
    const amount = round2(total * depPct / 100)
    residuo = round2(residuo - amount)
    rows.push({
      id: `p${now}`, type: 'acconto', amount, method: 'Bonifico', note: `Acconto ${depPct}%`, paid: false,
      dueMode: 'fissa', dueOffsetDays: 0, date: todayDisplay || formatItalian(new Date()), paidDate: null,
    })
  }
  if (residuo > 0.005) {
    const start = startOfDay(new Date())
    splitAmount(residuo, n).forEach((amount, i) => rows.push({
      id: `p${now + 1 + i}`, type: i === n - 1 ? 'saldo' : 'intermedio', amount, method: 'Bonifico',
      note: n > 1 ? `Rata ${i + 1} di ${n}` : '', paid: false, paidDate: null,
      dueMode: mode,
      dueOffsetDays: mode === 'fissa' ? 0 : offset + i * every,
      // Senza ancoraggio la data si propone a calendario; ancorata la
      // calcola il chiamante sulla consegna o sull'ordine.
      date: mode === 'fissa' && n > 1 ? formatItalian(addDays(start, (i + 1) * every)) : '',
    }))
  }
  return rows
}

// Descrizione in chiaro delle condizioni, uguale ovunque compaiano.
export function clientTermsLabel(terms, total = null) {
  if (!terms) return ''
  const min = Number(terms.payment_deposit_min_amount) || 0
  const pct = Number(terms.payment_deposit_percent) || 0
  const sotto = total !== null && min && total < min
  const acconto = pct > 0 && !sotto
    ? `Acconto ${pct}%${min && total === null ? ` (oltre € ${min.toLocaleString('it-IT')})` : ''}`
    : sotto ? `Nessun acconto sotto € ${min.toLocaleString('it-IT')}` : 'Nessun acconto'
  const mode = terms.payment_balance_due_mode || 'consegna'
  const gg = parseInt(terms.payment_balance_offset_days) || 0
  const base = mode === 'fissa' ? 'a date da concordare'
    : `${mode === 'ordine' ? 'alla conferma ordine' : 'alla consegna'}${gg ? ` + ${gg} gg` : ''}`
  const n = parseInt(terms.payment_installments) || 1
  const saldo = n > 1
    ? `saldo in ${n} rate ogni ${parseInt(terms.payment_installment_every_days) || 30} gg, la prima ${base}`
    : `saldo ${base}`
  return `${acconto} · ${saldo}`
}

// ─── Rating e abitudini di pagamento del cliente ─────────────────────────────

// Il rating misura una sola cosa: se il cliente rispetta le scadenze
// concordate. Una dilazione concessa e onorata non lo abbassa: e' una
// condizione commerciale decisa da noi. Quanto il cliente ci costa in termini
// di cassa sta nelle abitudini (paymentHabits), che sono numeri senza voto:
// un club piccolo ma serio non deve sembrare peggiore di uno grande.
export const RATING_INFO = {
  A:  { label: 'A', title: 'Affidabile' },
  B:  { label: 'B', title: 'Ritardi lievi' },
  C:  { label: 'C', title: 'Da seguire' },
  D:  { label: 'D', title: 'A rischio' },
  nd: { label: 'n.d.', title: 'Storico insufficiente' },
}

export function paymentRating(orders, today = new Date()) {
  const p = paymentProfile(orders, today)
  const t = p.typical
  let grade, reason
  if (p.hasOverdue && p.openDays > 60) {
    grade = 'D'; reason = `scaduto aperto da ${p.openDays} gg`
  } else if (t === null) {
    grade = p.hasOverdue ? 'C' : 'nd'
    reason = p.hasOverdue
      ? `scaduto aperto da ${p.openDays} gg`
      : `${p.count} ${p.count === 1 ? 'incasso registrato' : 'incassi registrati'}: ne servono almeno ${MIN_INCASSI_PER_GIUDIZIO}`
  } else if (t > 30) {
    grade = 'D'; reason = `ritardo tipico ${t} gg`
  } else if (p.hasOverdue || t > 15) {
    grade = 'C'; reason = p.hasOverdue ? `scaduto aperto da ${p.openDays} gg` : `ritardo tipico ${t} gg`
  } else if (t > 5) {
    grade = 'B'; reason = `ritardo tipico ${t} gg`
  } else {
    grade = 'A'
    reason = t <= 0 ? 'paga entro le scadenze concordate' : `ritardo tipico ${t} gg`
  }
  return { grade, reason, ...RATING_INFO[grade], profile: p }
}

const sumAmount = (rows) => rows.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0)

// Data in cui i soldi sono (o saranno) in cassa: l'incasso per una rata
// pagata con data registrata, la scadenza per una aperta.
const cashDate = (order, p) => {
  if (p.paid) return p.paidDateVerified === false ? null : startOfDay(parseDate(p.paidDate))
  return paymentDue(order, p).date
}

// Abitudini di pagamento su un insieme di ordini confermati dello stesso
// cliente. Tutte le medie sono pesate sull'importo: un ordine da venti euro
// pagato in un'unica soluzione non deve annullare un ordine da quindicimila.
export function paymentHabits(orders) {
  const list = (orders || [])
    .filter(o => (o.payments || []).length && sumAmount(o.payments) > 0)
    .map(o => {
      const pays = o.payments.filter(p => !isSuspectDueDate(o, p))
      const total = sumAmount(o.payments)
      const saldo = pays.filter(p => p.type !== 'acconto')
      return { o, pays, total, deposit: sumAmount(pays.filter(p => p.type === 'acconto')), saldo, ts: parseDate(o.date)?.getTime() || 0 }
    })
  if (!list.length) return null

  const grand = list.reduce((s, x) => s + x.total, 0)
  const depositShare = Math.round(list.reduce((s, x) => s + x.deposit, 0) / grand * 100)

  // Saldo rateizzato: conta solo il saldo, non l'acconto, che e' quasi sempre
  // la stessa percentuale e confonderebbe la misura.
  const split = list.filter(x => x.saldo.length > 1)
  const rateTipiche = split.length ? median(split.map(x => x.saldo.length)) : 1
  const rataMedia = split.length
    ? round2(split.reduce((s, x) => s + sumAmount(x.saldo), 0) / split.reduce((s, x) => s + x.saldo.length, 0))
    : null

  // Giorni medi di incasso dall'ordine e quota incassata prima della consegna.
  let wDays = 0, wDaysBase = 0, before = 0, beforeBase = 0
  for (const x of list) {
    const ordered = startOfDay(parseDate(x.o.date))
    const delivery = startOfDay(parseDate(x.o.actualDeliveryDate) || parseDate(x.o.deliveryDate))
    for (const p of x.pays) {
      const when = cashDate(x.o, p)
      const amt = parseFloat(p.amount) || 0
      if (!when || !amt) continue
      if (ordered) { wDays += amt * Math.max(0, (when - ordered) / DAY); wDaysBase += amt }
      if (delivery) { beforeBase += amt; if (when <= delivery) before += amt }
    }
  }

  // Segnale di cassa: l'ultimo ordine chiede piu' rate di un ordine
  // precedente piu' grande o uguale. A parita' di importo, piu' rate vuol
  // dire rate piu' piccole: spesso arriva prima dei ritardi.
  const sorted = [...list].sort((a, b) => a.ts - b.ts)
  const last = sorted.at(-1)
  const prevComparable = sorted.slice(0, -1).filter(x => x.total >= last.total * 0.9)
  const moreInstallments = last.saldo.length > 1 && prevComparable.length > 0
    && last.saldo.length > Math.max(...prevComparable.map(x => x.saldo.length))

  return {
    orders: list.length,
    depositShare,
    splitOrders: split.length,
    rateTipiche,
    rataMedia,
    daysToCash: wDaysBase ? Math.round(wDays / wDaysBase) : null,
    beforeDelivery: beforeBase ? Math.round(before / beforeBase * 100) : null,
    lastOrder: { id: last.o.id, installments: last.saldo.length, total: round2(last.total) },
    moreInstallments,
  }
}
