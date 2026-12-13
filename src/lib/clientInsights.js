// Andamento di un cliente, dai soli dati dell'Order App: fatturato per anno,
// ritmo dei riordini, modelli più ordinati. Solo ordini confermati (né
// preventivi né annullati), come il resto della scheda cliente.

import { isConfirmed, orderTotal, parseDate, artPieceCount, kitProductionQty } from '../utils/helpers.js'
import { normSp } from '../utils/issues.js'

const DAY = 86400000

// Fatturato per anno dell'ordine, dal più recente. Gli anni senza ordini tra
// il primo e l'ultimo restano, a zero: un buco è un'informazione.
export function revenueByYear(orders) {
  const by = new Map()
  for (const o of (orders || []).filter(isConfirmed)) {
    const d = parseDate(o.date)
    if (!d || isNaN(d)) continue
    const y = d.getFullYear()
    const cur = by.get(y) || { year: y, total: 0, orders: 0 }
    cur.total += orderTotal(o); cur.orders += 1
    by.set(y, cur)
  }
  if (!by.size) return []
  const years = [...by.keys()]
  const out = []
  for (let y = Math.max(...years); y >= Math.min(...years); y--) out.push(by.get(y) || { year: y, total: 0, orders: 0 })
  return out
}

// Ritmo dei riordini: giorni dall'ultimo ordine e intervallo tipico tra due
// ordini (mediana, così un ordine extra non sposta tutto). Con meno di tre
// date distinte il ritmo non si stima: un solo intervallo non è un'abitudine.
export function orderRhythm(orders, today = new Date()) {
  const days = [...new Set((orders || []).filter(isConfirmed)
    .map(o => parseDate(o.date)).filter(d => d && !isNaN(d))
    .map(d => Math.floor(d.getTime() / DAY)))].sort((a, b) => a - b)
  if (!days.length) return null
  const t = Math.floor(today.getTime() / DAY)
  const sinceLast = t - days[days.length - 1]
  if (days.length < 3) return { count: days.length, sinceLast, typical: null, expectedIn: null, late: false }
  const gaps = days.slice(1).map((d, i) => d - days[i]).sort((a, b) => a - b)
  const mid = Math.floor(gaps.length / 2)
  const typical = gaps.length % 2 ? gaps[mid] : Math.round((gaps[mid - 1] + gaps[mid]) / 2)
  return {
    count: days.length, sinceLast, typical,
    expectedIn: typical - sinceLast,
    // In ritardo quando supera il ritmo tipico di oltre un quinto (minimo 30 giorni).
    late: sinceLast > typical + Math.max(30, typical * 0.2),
  }
}

// Modelli più ordinati per pezzi: per codice SP normalizzato, o per
// categoria e descrizione quando il codice manca.
export function topModels(orders, limit = 5) {
  const by = new Map()
  for (const o of (orders || []).filter(isConfirmed)) {
    const seenInOrder = new Set()
    for (const kit of o.kits || []) {
      for (const a of kit.articles || []) {
        const sp = normSp(a.sp)
        const desc = (a.description || '').trim()
        if (!sp && !desc) continue
        const key = sp || `#${(a.category || '').trim().toLowerCase()}|${desc.toLowerCase()}`
        const pieces = artPieceCount(a) || (Number(a.estimatedQty) || 0)
          || (o.pricingMode === 'kit' ? kitProductionQty(o, kit) : 0)
        const cur = by.get(key) || { key, sp: (a.sp || '').trim(), label: desc || a.category || '', category: (a.category || '').trim(), pieces: 0, orders: 0 }
        cur.pieces += pieces
        if (!seenInOrder.has(key)) { cur.orders += 1; seenInOrder.add(key) }
        by.set(key, cur)
      }
    }
  }
  return [...by.values()].sort((a, b) => b.pieces - a.pieces || b.orders - a.orders).slice(0, limit)
}
