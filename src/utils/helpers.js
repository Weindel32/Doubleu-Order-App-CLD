import { paymentDelay } from './payments.js'
import { ADULT_SIZES, KIDS_SIZES } from '../tokens.js'

export function getAllArticles(order) {
  return (order.kits || []).flatMap(k => k.articles || [])
}

// Riporta su un ordine l'esito di una spedizione registrata (BollaModal): registro,
// stato, data di spedizione e segno "spedito" degli articoli (per id). Il resto
// dell'ordine, comprese le modifiche non ancora salvate, resta com'e'.
export function applyDeliveryUpdate(order, next) {
  if (!order || order.id !== next.id) return order
  // Campi assenti in next (es. solo il registro, dopo una data di arrivo) restano com'erano
  const flags = Object.fromEntries(getAllArticles(next).filter(a => a.id).map(a => [a.id, a.delivered]))
  return {
    ...order,
    deliveries: next.deliveries || order.deliveries || [], status: next.status || order.status,
    shippedDate: next.shippedDate || order.shippedDate || null,
    actualDeliveryDate: 'actualDeliveryDate' in next ? next.actualDeliveryDate || null : order.actualDeliveryDate || null,
    kits: (order.kits || []).map(k => ({ ...k, articles: (k.articles || []).map(a => a.id in flags ? { ...a, delivered: flags[a.id] } : a) })),
  }
}

// Stato dell'ordine dopo una spedizione registrata o annullata. Spedito tutto = ordine
// chiuso: CONSEGNATO subito, con consegna reale il giorno della spedizione (l'arrivo
// al cliente resta sulla singola spedizione). Spedito in parte = CONSEGNA PARZIALE.
// Dopo una registrazione un ordine già CONSEGNATO non torna indietro (es. ordini
// vecchi senza registro); dopo un annullamento sì, perché manca di nuovo qualcosa.
// null = stato invariato.
export function statusAfterShipping(order, { date = null, removed = false } = {}) {
  const arts = getAllArticles(order)
  const shipped = arts.filter(a => a.delivered).length
  const all = arts.length > 0 && shipped === arts.length
  const st = order.status
  if (all) return st === 'CONSEGNATO' ? null : { status: 'CONSEGNATO', actualDeliveryDate: order.actualDeliveryDate || date || null }
  const reopen = st === 'CONSEGNATO' && removed
  if (shipped > 0) return ['CONFERMATO', 'IN PRODUZIONE'].includes(st) || reopen ? { status: 'CONSEGNA PARZIALE', actualDeliveryDate: null } : null
  return st === 'CONSEGNA PARZIALE' && removed || reopen ? { status: 'IN PRODUZIONE', actualDeliveryDate: null } : null
}

// ── Order status predicates ───────────────────────────────────────
// Un ordine annullato resta in archivio ma è escluso da fatturato,
// pezzi prodotti e alert pagamenti (tracciato a parte nelle statistiche).
export const isCancelled = order => order.status === 'ANNULLATO'
export const isQuote     = order => order.status === 'PREVENTIVO'
export const isConfirmed = order => order.status !== 'PREVENTIVO' && order.status !== 'ANNULLATO'

export function artPieceCount(art) {
  return ADULT_SIZES.reduce((s, sz) => s + (art.sizes?.adult?.[sz] || 0), 0)
       + KIDS_SIZES.reduce((s, sz)  => s + (art.sizes?.kids?.[sz]  || 0), 0)
       + (art.sizes?.uni || 0)
}

// ── Kit pricing: price × kit.quantity (per-kit), fallback to order.kitQuantity for old records
//    (kit.omaggio è in più rispetto a kit.quantity, non entra nel fatturato)
// ── Single pricing: price × pieces per article
// Nel pricing singolo la quantità fatturabile esclude i pezzi omaggio
// (le taglie sono i pezzi reali, «di cui X in omaggio»); nel pricing a kit
// l'omaggio è in più e non si tocca. La quantità da produrre/consegnare
// resta quella delle taglie inserite per ogni articolo, mai toccata qui.
export function orderSubtotal(order) {
  if (!order.kits) return 0
  if (order.pricingMode === 'kit') {
    return order.kits.reduce((sum, kit) => sum + kitLineBase(order, kit), 0)
  }
  return getAllArticles(order).reduce((sum, a) => sum + artLineBase(a), 0)
}

// ── Shipping is a flat cost added to the total (net, not subject to IVA)
export function orderShipping(order) {
  return parseFloat(order.shipping) || 0
}

// ── Sconto ────────────────────────────────────────────────────────
// discountMode: 'nessuno' | 'ordine' (default, sull'intero subtotale)
// | 'articolo' (per riga: per articolo in pricing singolo, per kit in
// pricing kit). Gli ordini salvati prima di questa modalità non hanno
// il campo e ricadono su 'ordine', quindi restano invariati.
// discountType: 'percentuale' (% sulla base) | 'importo' (€ sulla riga).
export function discountAmount(base, type, value) {
  const v = parseFloat(value) || 0
  if (v <= 0 || base <= 0) return 0
  const amount = type === 'importo' ? v : base * (v / 100)
  return Math.min(amount, base)
}

// Pezzi dell'articolo al netto dell'omaggio — solo per il fatturato: la
// produzione/consegna deve sempre vedere il totale pieno, mai questo.
export function artBillablePieces(art) {
  const pieces = artPieceCount(art) || parseInt(art.estimatedQty) || 0
  return Math.max(0, pieces - (parseFloat(art.omaggio) || 0))
}

export function artLineBase(art) {
  return (parseFloat(art.price) || 0) * artBillablePieces(art)
}

// Quantità di kit fatturabile: la quantità ordinata (persone/kit pagati).
// I kit omaggio sono IN PIÙ rispetto a questa quantità (es. 60 tute pagate
// + 6 allo staff), quindi non la riducono mai: il totale non cambia se si
// aggiunge un omaggio. Un numero deciso da chi compila l'ordine — non
// dedotto dai singoli capi omaggio (un kit può avere pezzi diversi tra loro,
// es. pantaloncino per un kit uomo e gonnellino per un kit donna).
export function kitBillableQty(order, kit) {
  return parseInt(kit.quantity) || parseInt(order.kitQuantity) || 0
}

// Kit da produrre: i pagati più quelli in omaggio.
export function kitProductionQty(order, kit) {
  return kitBillableQty(order, kit) + (parseFloat(kit.omaggio) || 0)
}

export function kitLineBase(order, kit) {
  return (parseFloat(kit.price) || 0) * kitBillableQty(order, kit)
}

export function artLineDiscount(art) {
  return discountAmount(artLineBase(art), art.discountType, art.discountValue)
}

export function kitLineDiscount(order, kit) {
  return discountAmount(kitLineBase(order, kit), kit.discountType, kit.discountValue)
}

// Sconto di riga effettivamente applicato: vale solo in modalità
// 'articolo' e solo per il pricing corrispondente, così i valori
// rimasti su articoli/kit non compaiono se poi si torna allo sconto
// sull'intero ordine.
export function artDiscountApplied(order, art) {
  if (order.discountMode !== 'articolo' || order.pricingMode === 'kit') return 0
  return artLineDiscount(art)
}

export function kitDiscountApplied(order, kit) {
  if (order.discountMode !== 'articolo' || order.pricingMode !== 'kit') return 0
  return kitLineDiscount(order, kit)
}

export function orderDiscount(order) {
  if (order.discountMode === 'nessuno') return 0
  if (order.discountMode === 'articolo') {
    if (order.pricingMode === 'kit') {
      return (order.kits || []).reduce((s, kit) => s + kitLineDiscount(order, kit), 0)
    }
    return getAllArticles(order).reduce((s, art) => s + artLineDiscount(art), 0)
  }
  return discountAmount(orderSubtotal(order), order.discountType, order.discountValue)
}

// ── Imponibile: subtotale al netto dello sconto. È la base dell'IVA.
export function orderTaxable(order) {
  return orderSubtotal(order) - orderDiscount(order)
}

export function orderIVA(order) {
  if (!order.ivaEnabled) return 0
  return orderTaxable(order) * ((parseFloat(order.ivaRate) || 22) / 100)
}

// Prezzo unitario IVA inclusa, ricavato dal netto salvato. Nel database i
// prezzi restano netti (li leggono anche Finance e i pagamenti): questo è
// solo il prezzo come lo si comunica al club. Arrotondato al centesimo, dal
// netto a 4+ decimali torna sempre il prezzo ivato di partenza (37,7049 → 46,00).
export function grossUnitPrice(order, net) {
  const n = parseFloat(net) || 0
  if (!order || !order.ivaEnabled) return n
  return Math.round(n * (1 + (parseFloat(order.ivaRate) || 22) / 100) * 100) / 100
}

// Al centesimo: un totale e' un importo da fatturare. Senza arrotondamento
// l'IVA lasciava frazioni di centesimo (1.319,7228 €) e la virgola mobile
// residui come 0,0000000000002 €, abbastanza per far risultare "da
// incassare" un ordine pagato per intero.
const cents = (n) => Math.round((Number(n) || 0) * 100) / 100

export function orderTotal(order) {
  return cents(orderTaxable(order) + orderIVA(order) + orderShipping(order))
}

export function paymentSummary(order) {
  const total   = orderTotal(order)
  const paid    = cents((order.payments || []).filter(p => p.paid).reduce((s, p)  => s + (parseFloat(p.amount) || 0), 0))
  const pending = cents((order.payments || []).filter(p => !p.paid).reduce((s, p) => s + (parseFloat(p.amount) || 0), 0))
  return { total, paid, pending, residual: Math.max(0, cents(total - paid - pending)) }
}

export function parseDate(str) {
  if (!str) return null
  const [d, m, y] = str.split('/')
  return new Date(+y, +m - 1, +d)
}

export function daysUntilDelivery(order) {
  const delivery = parseDate(order.deliveryDate)
  if (!delivery) return null
  const today = new Date(); today.setHours(0,0,0,0)
  return Math.round((delivery - today) / 86400000)
}

export function needsAlert(order) {
  if (['CONSEGNATO', 'ANNULLATO'].includes(order.status)) return false
  const days = daysUntilDelivery(order)
  if (days === null) return false
  return days <= (order.alertDays || 7)
}

// ── Prossime azioni ──────────────────────────────────────────────
// Un ordine già confermato (non più un preventivo) il cui articolo non ha
// ancora nessuna taglia inserita, pur avendo prezzo/quantità già decisi —
// è un ordine bloccato: prezzo e prodotto sono chiari, manca solo la
// distribuzione taglie da parte del cliente.
export function missingSizeArticles(order) {
  if (order.status !== 'CONFERMATO' && order.status !== 'IN PRODUZIONE') return []
  return (order.kits || []).flatMap(kit => (kit.articles || []).filter(art => {
    if (artPieceCount(art) > 0) return false
    if (order.pricingMode === 'kit') return (parseInt(kit.quantity) || 0) > 0
    return (parseFloat(art.price) || 0) > 0 || (parseFloat(art.estimatedQty) || 0) > 0
  }))
}

export function hasMissingSizes(order) {
  return missingSizeArticles(order).length > 0
}

// Pagamenti pianificati con data già passata e non ancora segnati come
// incassati — vanno verificati ora, a differenza di un pagamento
// pianificato per il mese prossimo che non richiede ancora nulla.
// La scadenza effettiva di un pagamento puo' essere ancorata alla consegna
// reale, quindi il calcolo vive in utils/payments.js. Qui resta solo il
// filtro, per non spezzare i chiamanti storici.
export function overduePayments(order) {
  return (order.payments || []).filter(p => {
    if (p.paid || !(parseFloat(p.amount) > 0)) return false
    const delay = paymentDelay(order, p)
    return delay !== null && delay > 0
  })
}

export function hasOverduePayment(order) {
  return overduePayments(order).length > 0
}

// Importo in euro, formato italiano con separatore delle migliaia anche
// sotto i 10.000 (toLocaleString('it-IT') scrive «1085,80»): «€ 3.900,00».
export function formatEuro(value, decimals = 2) {
  const n = Number(value) || 0
  const [int, dec] = Math.abs(n).toFixed(decimals).split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${n < 0 ? '−' : ''}€ ${grouped}${dec ? ',' + dec : ''}`
}
