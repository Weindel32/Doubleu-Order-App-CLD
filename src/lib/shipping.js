// ─── Spedizioni ──────────────────────────────────────────────────
// Ogni spedizione (bolla di un ordine o invio campioni) ha due momenti:
// parte (data di spedizione) e arriva al cliente (data di consegna). Lo
// stato dell'ordine segue le sue spedizioni:
//   qualche articolo ancora da spedire      → CONSEGNA PARZIALE
//   tutto spedito, qualcosa ancora in viaggio → SPEDITO
//   tutte le spedizioni consegnate           → CONSEGNATO
// Le date degli ordini sono 'gg/mm/aaaa', quelle dei campioni ISO.

import { getAllArticles } from '../utils/helpers.js'

// Corrieri usati (via Mail Boxes Etc.). Il valore salvato è il nome:
// una scelta fissa, così le medie per corriere non si spezzano tra
// "BRT" e "Bartolini".
export const COURIERS = ['BRT', 'SDA', 'UPS', 'A mano', 'Altro']

// Pagina pubblica di tracciamento del corriere. BRT apre la sua ricerca senza
// il numero (non accetta il numero nel link): per questo il numero si copia
// negli appunti al clic, pronto da incollare. SDA passa dal tracciamento Poste.
const TRACK_URL = {
  BRT: n => `https://vas.brt.it/vas/sped_det_show.hsm?referer=sped_numspe_par.htm&Nspediz=${n}`,
  SDA: n => `https://www.poste.it/cerca/index.html#/risultati-spedizioni/${n}`,
  UPS: n => `https://www.ups.com/track?loc=it_IT&tracknum=${n}`,
}

// Nomi scritti a mano prima della scelta fissa → corriere riconosciuto
export function normalizeCourier(name) {
  const n = String(name || '').trim().toLowerCase()
  if (!n) return ''
  if (n.includes('brt') || n.includes('bartolini')) return 'BRT'
  if (n.includes('sda')) return 'SDA'
  if (n.includes('ups')) return 'UPS'
  if (n.includes('mano')) return 'A mano'
  return String(name).trim()
}

export function trackingUrl(courier, tracking) {
  const t = String(tracking || '').replace(/\s+/g, '')
  const f = TRACK_URL[normalizeCourier(courier)]
  return t && f ? f(encodeURIComponent(t)) : null
}

// ── Date ─────────────────────────────────────────────────────────
// Accetta 'gg/mm/aaaa' o 'aaaa-mm-gg'; restituisce un Date locale a mezzanotte.
export function toDate(str) {
  if (!str) return null
  let y, m, d
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) [y, m, d] = str.slice(0, 10).split('-').map(Number)
  else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) [d, m, y] = str.split('/').map(Number)
  else return null
  const dt = new Date(y, m - 1, d)
  return isNaN(dt) ? null : dt
}

const isoOf = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`

// Giorni lavorativi (lun–ven) di viaggio tra partenza e arrivo: un pacco
// partito venerdì e arrivato lunedì ha viaggiato 1 giorno, non 3.
export function workingDaysBetween(from, to) {
  const a = toDate(from), b = toDate(to)
  if (!a || !b || b < a) return null
  let n = 0
  for (const d = new Date(a); d < b; d.setDate(d.getDate() + 1)) {
    const next = new Date(d); next.setDate(next.getDate() + 1)
    const wd = next.getDay()
    if (wd !== 0 && wd !== 6) n++
  }
  return n
}

// Giorni di calendario da una data a oggi (per "in viaggio da")
export function daysSinceDate(str, today = new Date()) {
  const a = toDate(str)
  if (!a) return null
  const t = new Date(today); t.setHours(0, 0, 0, 0)
  return Math.round((t - a) / 86400000)
}

// ── Stato dell'ordine ────────────────────────────────────────────
const SHIPPING_FLOW = ['CONFERMATO', 'IN PRODUZIONE', 'CONSEGNA PARZIALE', 'SPEDITO', 'CONSEGNATO']

// Ordine partito tutto: per produzione e scadenze è chiuso come un consegnato
export const isShippedOut = (status) => status === 'SPEDITO' || status === 'CONSEGNATO'

// Stato che l'ordine deve avere dopo una modifica alle sue spedizioni, con la
// data di consegna reale (l'ultimo arrivo) quando è tutto consegnato.
// null = niente da cambiare: preventivi, annullati e ordini senza spedizioni
// registrate (i vecchi CONSEGNATO segnati a mano restano come sono).
export function shippingStatus(order, deliveries = order?.deliveries || []) {
  if (!order || !SHIPPING_FLOW.includes(order.status)) return null
  const arts = getAllArticles(order)
  if (!deliveries.length) {
    // Annullata l'unica spedizione: non è partito più niente, l'ordine si riapre
    const reopen = ['CONSEGNA PARZIALE', 'SPEDITO', 'CONSEGNATO'].includes(order.status) && arts.length > 0 && !arts.some(a => a.delivered)
    return reopen ? { status: 'IN PRODUZIONE', actualDeliveryDate: null } : null
  }
  const allShipped = arts.length > 0 && arts.every(a => a.delivered)
  const someShipped = arts.some(a => a.delivered)
  let status
  if (!allShipped) status = someShipped ? 'CONSEGNA PARZIALE' : order.status
  else status = deliveries.every(d => d.arrived) ? 'CONSEGNATO' : 'SPEDITO'
  const actualDeliveryDate = status === 'CONSEGNATO'
    ? deliveries.map(d => d.arrived).sort((x, y) => toDate(y) - toDate(x))[0]
    : null
  if (status === order.status && (status !== 'CONSEGNATO' || actualDeliveryDate === order.actualDeliveryDate)) return null
  return { status, actualDeliveryDate }
}

// ── Registro unico (ordini + campioni) ───────────────────────────
// Una riga per spedizione, con le date in ISO per ordinare e confrontare.
export function shipmentRows(orders = [], samples = [], sampleLabel = (sh) => sh.recipient_name || '—') {
  const rows = []
  for (const o of orders) {
    if (o.status === 'PREVENTIVO' || o.status === 'ANNULLATO') continue
    const arts = getAllArticles(o)
    for (const d of o.deliveries || []) {
      const mine = arts.filter(a => (d.articles || []).includes(a.id))
      rows.push({
        key: `o:${o.id}:${d.id}`, kind: 'ordine', order: o, delivery: d,
        ref: o.id, client: o.client, courier: normalizeCourier(d.courier), tracking: d.tracking || '',
        packages: d.packages || null, articles: mine.length,
        shipped: d.date ? isoOf(toDate(d.date)) : '', arrived: d.arrived ? isoOf(toDate(d.arrived)) : '',
      })
    }
  }
  for (const sh of samples) {
    if (!sh.shipped_date) continue
    rows.push({
      key: `c:${sh.id}`, kind: 'campioni', sample: sh,
      ref: 'Campioni', client: sampleLabel(sh), courier: normalizeCourier(sh.carrier), tracking: sh.tracking || '',
      packages: null, articles: (sh.items || []).length,
      shipped: sh.shipped_date.slice(0, 10), arrived: sh.delivery_date ? sh.delivery_date.slice(0, 10) : '',
    })
  }
  return rows.sort((a, b) => b.shipped.localeCompare(a.shipped))
}

// Spedizioni in viaggio da più di questi giorni: da controllare
export const LATE_TRANSIT_DAYS = 7

export const isLateInTransit = (row, today = new Date()) =>
  !row.arrived && row.courier !== 'A mano' && (daysSinceDate(row.shipped, today) ?? 0) > LATE_TRANSIT_DAYS

// Tempo medio di consegna per corriere, in giorni lavorativi, sulle
// spedizioni con entrambe le date. Consegne a mano escluse.
export function courierAverages(rows) {
  const by = {}
  for (const r of rows) {
    if (!r.arrived || !r.courier || r.courier === 'A mano') continue
    const days = workingDaysBetween(r.shipped, r.arrived)
    if (days === null) continue
    ;(by[r.courier] ||= []).push(days)
  }
  return Object.entries(by)
    .map(([courier, list]) => ({ courier, count: list.length, avg: list.reduce((s, n) => s + n, 0) / list.length }))
    .sort((a, b) => b.count - a.count)
}
