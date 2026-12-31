import { parseDate } from '../utils/helpers.js'

// Nota sul ritardo di consegna: da chi dipende e perché. Non toglie
// l'ordine dagli avvisi: li accompagna, così un ritardo del cliente non si
// legge come un ritardo di produzione.
export const DELAY_CAUSES = [
  { value: 'cliente',    label: 'Cliente' },
  { value: 'produzione', label: 'Produzione' },
  { value: 'fornitore',  label: 'Fornitore' },
]

// { label, note, text } oppure null se sull'ordine non c'è nulla.
// label sta nel badge, text è la versione su una riga.
export function delayInfo(order) {
  const cause = DELAY_CAUSES.find(c => c.value === order?.delayCause)
  const note = String(order?.delayNote || '').trim()
  if (!cause && !note) return null
  return { cause: cause?.value || null, label: cause ? `Causa ${cause.label.toLowerCase()}` : 'Nota', note, text: [cause && `Causa: ${cause.label.toLowerCase()}`, note].filter(Boolean).join(' · ') }
}

// Puntualità sugli ordini consegnati: giorni tra consegna prevista e reale
// (>0 = in ritardo). `own` è la stessa media senza i ritardi dovuti al
// cliente: la nostra puntualità. I ritardi del fornitore restano dentro,
// perché la scelta del fornitore è nostra. Un ordine con la causa indicata
// ma consegnato in tempo conta normalmente. null se non c'è nulla da misurare.
export function deliveryPerformance(orders) {
  const rows = []
  for (const o of orders || []) {
    if (o.status !== 'CONSEGNATO') continue
    const planned = parseDate(o.deliveryDate), actual = parseDate(o.actualDeliveryDate)
    const days = planned && actual ? Math.round((actual - planned) / 86400000) : NaN
    if (Number.isFinite(days)) rows.push({ days, client: days > 0 && o.delayCause === 'cliente' })
  }
  if (!rows.length) return null
  const mean = (list) => list.length ? Math.round(list.reduce((s, r) => s + r.days, 0) / list.length) : null
  const own = rows.filter(r => !r.client)
  return {
    avg: mean(rows), total: rows.length,
    onTime: rows.filter(r => r.days <= 0).length,
    mild: rows.filter(r => r.days > 0 && r.days <= 10).length,
    severe: rows.filter(r => r.days > 10).length,
    own: { avg: mean(own), total: own.length, excluded: rows.length - own.length },
  }
}
