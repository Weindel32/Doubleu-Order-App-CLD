import { getAllArticles, artPieceCount, orderTotal, paymentSummary, isConfirmed, isCancelled, isQuote } from '../utils/helpers.js'
import { revenueByYear } from './revenue.js'
import { deliveryPerformance } from './delay.js'

// Numeri del report annuale (PDF di Analytics). Funzione pura, stesse regole
// della pagina, ristrette a un anno: gli ordini contano nell'anno della loro
// data, gli incassi in quello in cui i soldi sono arrivati, le consegne in
// quello della consegna reale.

const yearOf = (date) => { const y = parseInt(String(date || '').split('/')[2]); return y >= 2000 && y <= 2100 ? y : null }

export function reportYears(orders) {
  return [...new Set((orders || []).filter(isConfirmed).map(o => yearOf(o.date)).filter(Boolean))].sort((a, b) => b - a)
}

const monthly = (orders, year) => {
  const out = Array(12).fill(0)
  for (const o of orders) {
    const m = parseInt(String(o.date).split('/')[1]) - 1
    if (yearOf(o.date) === year && m >= 0 && m < 12) out[m] += orderTotal(o)
  }
  return out
}
const ranked = (obj) => Object.entries(obj).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])

// Ordini confermati di un anno: quelli di cui chiedere il margine.
export const reportOrders = (orders, year) => (orders || []).filter(o => isConfirmed(o) && yearOf(o.date) === year)

// Margine lordo dai consuntivi del Production Sheet (lib/orderMarginsApi.js):
// solo gli ordini con spese registrate, contati anche se il consuntivo e'
// aperto. Senza la copertura il numero ingannerebbe, quindi viaggia insieme.
function marginSummary(mine, margins, net) {
  const byId = Object.fromEntries(margins.map(m => [m.id, m]))
  const sum = (list) => {
    const rows = list.map(o => byId[o.id]).filter(m => m && m.revenue > 0)
    if (!rows.length) return null
    const revenue = rows.reduce((s, m) => s + m.revenue, 0)
    const profit = revenue - rows.reduce((s, m) => s + m.cost, 0)
    return { revenue, profit, pct: Math.round(profit / revenue * 1000) / 10, orders: rows.length, total: list.length,
      open: rows.filter(m => !m.closed).length, development: rows.reduce((s, m) => s + (m.development || 0), 0) }
  }
  const total = sum(mine)
  return {
    total, coverage: total && net > 0 ? Math.min(100, Math.round(total.revenue / net * 100)) : 0,
    byClub: Object.fromEntries([...new Set(mine.map(o => o.client))].map(c => [c, sum(mine.filter(o => o.client === c))])),
    // Fasi previste che nel conto valgono zero: il margine puo' essere gonfiato
    toCheck: mine.map(o => byId[o.id]).filter(m => m?.emptyPhases?.length)
      .map(m => ({ id: m.id, phases: m.emptyPhases.map(p => p.name), planned: m.emptyPhases.reduce((s, p) => s + p.planned, 0) })),
  }
}

// margins: null = Production Sheet non letto, il report esce senza margine.
export function annualReport(orders, year, margins = null) {
  const all = (orders || []).filter(isConfirmed)
  const mine = reportOrders(orders, year)
  const byYear = Object.fromEntries(revenueByYear(orders).entries)
  const cur = byYear[year] || { value: 0, net: 0, collected: 0 }
  const prev = byYear[year - 1] || null

  const clubs = {}, categories = {}
  let pieces = 0, gifts = 0, pending = 0, residual = 0, soci = 0
  for (const o of mine) {
    const total = orderTotal(o), pay = paymentSummary(o)
    const club = (clubs[o.client] ||= { name: o.client, total: 0, orders: 0 })
    club.total += total; club.orders++
    pending += pay.pending; residual += pay.residual
    if (o.orderType === 'soci') soci += total
    for (const a of getAllArticles(o)) {
      const pz = artPieceCount(a)
      pieces += pz; gifts += a.omaggio || 0
      const cat = a.category || 'Altro'
      categories[cat] = (categories[cat] || 0) + pz
    }
  }

  const inYear = (orders || []).filter(o => yearOf(o.date) === year)
  const converted = inYear.filter(o => o.convertedFromQuote && !isQuote(o)).length
  const lost = inYear.filter(o => isQuote(o) && o.lost).length
  const open = inYear.filter(o => isQuote(o) && !o.lost).length

  return {
    year, prevYear: prev ? year - 1 : null,
    value: cur.value, net: cur.net, collected: cur.collected, prevValue: prev?.value ?? null,
    growth: prev?.value > 0 ? Math.round((cur.value - prev.value) / prev.value * 100) : null,
    pending, residual, orders: mine.length, average: mine.length ? cur.value / mine.length : 0,
    clubs: Object.values(clubs).sort((a, b) => b.total - a.total),
    months: monthly(all, year), prevMonths: prev ? monthly(all, year - 1) : null,
    margin: margins ? marginSummary(mine, margins, cur.net) : null,
    institutional: cur.value - soci, soci,
    pieces, gifts, categories: ranked(categories),
    delivery: deliveryPerformance((orders || []).filter(o => yearOf(o.actualDeliveryDate) === year)),
    quotes: { converted, lost, open, rate: converted + lost ? Math.round(converted / (converted + lost) * 100) : null },
    cancelled: inYear.filter(isCancelled).length,
  }
}
