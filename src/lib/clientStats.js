import { orderTotal, parseDate, isConfirmed } from '../utils/helpers.js'
import { sampleInvested } from '../utils/samples.js'
import { paymentProfile, paymentRating, paymentHabits } from '../utils/payments.js'

export const normalizeName = (name) => (name || '').trim().replace(/\s+/g, ' ').toLowerCase()

const getTier = (total) => total >= 4000 ? 'ANCHOR' : total >= 1000 ? 'ALLIED' : 'SCOUT'

// Arricchisce un cliente con ordini/campionature collegati (per client_id,
// con fallback sul nome normalizzato per chi non è ancora collegato) e le
// metriche derivate usate sia dalla lista Clienti che dalla card unificata.
// Ordini di un cliente: quelli collegati per client_id, più quelli non
// ancora collegati con lo stesso nome. Il nome scritto nell'ordine da solo
// non basta: dopo una rinomina gli ordini collegati restano del cliente.
export function clientOrderGroups(c, orders) {
  const linked    = c.id ? orders.filter(o => o.clientId === c.id) : []
  const textMatch = orders.filter(o => !o.clientId && normalizeName(o.client) === normalizeName(c.name))
  return { linked, textMatch }
}
export const ordersOfClient = (c, orders) => { const { linked, textMatch } = clientOrderGroups(c, orders); return [...linked, ...textMatch] }

export function enrichClient(c, orders, shipments) {
  const { linked, textMatch } = clientOrderGroups(c, orders)
  const allOrders   = [...linked, ...textMatch]
  const confirmed   = allOrders.filter(isConfirmed)
  const total       = confirmed.reduce((sum, o) => sum + orderTotal(o), 0)
  const pieces      = confirmed.reduce((sum, o) => sum + (o.pieces || 0), 0)
  const totalIst    = confirmed.filter(o => o.orderType !== 'soci').reduce((sum, o) => sum + orderTotal(o), 0)
  const totalSoci   = confirmed.filter(o => o.orderType === 'soci').reduce((sum, o) => sum + orderTotal(o), 0)
  const unlinkable  = textMatch.filter(o => o.status !== 'PREVENTIVO')
  const nonConfirmed = allOrders.filter(o => !isConfirmed(o))
  const lastTs      = confirmed.reduce((max, o) => { const d = parseDate(o.date); return d && d.getTime() > max ? d.getTime() : max }, 0)
  const lastOrder   = confirmed.reduce((best, o) => { const d = parseDate(o.date); return d && d.getTime() === lastTs ? o.date : best }, null)
  // Campionature: collegate per client_id, con fallback sul nome per
  // gli invii registrati a un destinatario non ancora in anagrafica
  const samples   = shipments.filter(sh => sh.client_id === c.id || (!sh.client_id && !sh.prospect_id && normalizeName(sh.recipient_name) === normalizeName(c.name)))
  const sampleInv = samples.reduce((v, sh) => v + sampleInvested(sh), 0)
  // Profilo pagatore: calcolato dallo storico incassi, non digitato a mano.
  // Un giudizio scritto una volta invecchia e diventa un pregiudizio; questo
  // si aggiorna da se' a ogni incasso registrato.
  const payer = paymentProfile(confirmed)
  // Dilazioni concesse: un cliente puntuale sulle tranche che ha chiesto non
  // e' lo stesso di uno puntuale sul saldo pieno, e il ritardo medio da solo
  // non li distingue.
  const installmentOrders = confirmed.filter(o => o.installmentsGranted).length
  // Rating (rispetta le scadenze?) e abitudini (quanto ci costa in cassa):
  // due misure separate, perche' una dilazione concordata e onorata non e'
  // un difetto del cliente.
  const rating = paymentRating(confirmed)
  const habits = paymentHabits(confirmed)
  return { ...c, rating, habits, allOrders, confirmed, total, pieces, totalIst, totalSoci, tier: getTier(total), unlinkable, nonConfirmed, lastTs, lastOrder, samples, sampleInv, payer, installmentOrders }
}
