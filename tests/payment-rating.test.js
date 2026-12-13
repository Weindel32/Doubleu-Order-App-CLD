import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paymentsFromClientTerms, clientTermsLabel, paymentRating, paymentHabits } from '../src/utils/payments.js'
import { negotiationPreset, paymentsFromNegotiation } from '../src/utils/negotiation.js'

const today = new Date(2026, 11, 13)
const pay = (o) => ({ method: 'Bonifico', paidDateVerified: true, dueOffsetDays: 0, ...o })

test('condizioni cliente: acconto 50% + saldo in 3 rate ancorate alla consegna', () => {
  const terms = { payment_deposit_percent: 50, payment_balance_due_mode: 'consegna', payment_balance_offset_days: 0, payment_installments: 3, payment_installment_every_days: 30 }
  const rows = paymentsFromClientTerms(terms, 3900, { todayDisplay: '13/12/2026', now: 1 })
  assert.deepEqual(rows.map(r => [r.type, r.amount, r.dueMode, r.dueOffsetDays]), [
    ['acconto', 1950, 'fissa', 0], ['intermedio', 650, 'consegna', 0], ['intermedio', 650, 'consegna', 30], ['saldo', 650, 'consegna', 60],
  ])
  assert.equal(clientTermsLabel(terms, 3900), 'Acconto 50% · saldo in 3 rate ogni 30 gg, la prima alla consegna')
})

test('condizioni cliente: senza rate resta il comportamento di prima', () => {
  const terms = { payment_deposit_percent: 30, payment_deposit_min_amount: 500, payment_balance_due_mode: 'consegna', payment_balance_offset_days: 30 }
  assert.deepEqual(paymentsFromClientTerms(terms, 1000, { now: 1 }).map(r => [r.type, r.amount, r.dueOffsetDays]), [['acconto', 300, 0], ['saldo', 700, 30]])
  // Sotto la soglia niente acconto
  assert.deepEqual(paymentsFromClientTerms(terms, 200, { now: 1 }).map(r => r.type), ['saldo'])
})

// Due clienti con la stessa struttura (50% + saldo rateizzato) e ordini di
// dimensione diversa: stesso rating se rispettano le date.
const ordine = (id, date, delivery, total, rate, paidLate = 0) => ({
  id, date, deliveryDate: delivery, actualDeliveryDate: delivery, status: 'CONSEGNATO',
  payments: [
    pay({ id: id + 'a', type: 'acconto', amount: total / 2, dueMode: 'ordine', date, paid: true, paidDate: date }),
    ...Array.from({ length: rate }, (_, i) => pay({
      id: id + i, type: i === rate - 1 ? 'saldo' : 'intermedio', amount: total / 2 / rate,
      dueMode: 'consegna', dueOffsetDays: i * 30, paid: true,
      paidDate: null, // riempita sotto
    })),
  ],
})
const fillPaid = (o, late) => {
  const [d, m, y] = o.deliveryDate.split('/')
  o.payments.filter(p => p.type !== 'acconto').forEach(p => {
    const x = new Date(+y, +m - 1, +d + p.dueOffsetDays + late)
    p.paidDate = `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`
  })
  return o
}

test('rating: dilazione concordata e rispettata non abbassa il rating', () => {
  const grande = [fillPaid(ordine('S1', '05/06/2026', '30/07/2026', 15270, 2), 0)]
  const piccolo = [fillPaid(ordine('E1', '05/06/2026', '30/07/2026', 3900, 3), 0)]
  assert.equal(paymentRating(grande, today).grade, 'A')
  assert.equal(paymentRating(piccolo, today).grade, 'A')
  const hS = paymentHabits(grande), hE = paymentHabits(piccolo)
  assert.equal(hS.depositShare, 50)
  assert.equal(hE.rateTipiche, 3)
  assert.equal(hS.rataMedia, 3817.5)
  assert.equal(hE.rataMedia, 650)
  assert.equal(hE.beforeDelivery, 50 + Math.round(650 / 3900 * 100))
})

test('rating: ritardi e scaduti', () => {
  assert.equal(paymentRating([fillPaid(ordine('X', '05/06/2026', '30/07/2026', 900, 3), 10)], today).grade, 'B')
  assert.equal(paymentRating([fillPaid(ordine('X', '05/06/2026', '30/07/2026', 900, 3), 40)], today).grade, 'D')
  const aperto = fillPaid(ordine('Y', '05/06/2026', '30/07/2026', 900, 3), 0)
  aperto.payments.at(-1).paid = false
  aperto.payments.at(-1).paidDate = null
  const r = paymentRating([aperto], today)
  assert.equal(r.grade, 'D') // saldo scaduto il 28/09, oltre 60 gg
  assert.match(r.reason, /scaduto aperto/)
  assert.equal(paymentRating([], today).grade, 'nd')
})

test('abitudini: avviso se a parità di importo chiede più rate', () => {
  const prima = fillPaid(ordine('E0', '05/01/2026', '28/02/2026', 4800, 1), 0)
  const dopo = fillPaid(ordine('E1', '05/06/2026', '30/07/2026', 3900, 3), 0)
  assert.equal(paymentHabits([prima, dopo]).moreInstallments, true)
  // Un ordine più piccolo prima con meno rate non conta come confronto
  const piccolo = fillPaid(ordine('E0', '05/01/2026', '28/02/2026', 500, 1), 0)
  assert.equal(paymentHabits([piccolo, dopo]).moreInstallments, false)
})

test('trattativa: modalità pronte che sommano sempre al 100%', () => {
  const p = negotiationPreset('acconto_rate', { parts: 3, deposit: 50 })
  assert.equal(p.depositPct, 50)
  assert.deepEqual(p.installments.map(r => r.days), [0, 30, 60])
  assert.equal(Math.round(p.installments.reduce((a, r) => a + r.pct, 0) * 100) / 100, 50)
  const { rows, over } = paymentsFromNegotiation(p, 3900, '13/12/2026')
  assert.equal(over, false)
  assert.equal(Math.round(rows.reduce((a, r) => a + r.amount, 0) * 100) / 100, 3900)
  assert.deepEqual(negotiationPreset('ordine'), { depositPct: 100, installments: [] })
  assert.equal(negotiationPreset('rate', { parts: 3 }).installments.at(-1).pct, 33.34)
})
