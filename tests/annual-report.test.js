import { test } from 'node:test'
import assert from 'node:assert/strict'
import { annualReport, reportYears } from '../src/lib/annualReport.js'
import { allOrdersRows } from '../src/utils/exportCSV.js'

const order = (id, date, price, over = {}) => ({
  id, client: 'CLUB A', date, status: 'CONSEGNATO', pricingMode: 'singolo', pieces: 10, orderType: 'istituzionale',
  kits: [{ articles: [{ category: 'Polo', price, omaggio: 0, sizes: { adult: { M: 10 }, kids: {}, uni: 0 } }] }], payments: [], ...over,
})
const paid = (amount, paidDate) => ({ type: 'acconto', amount, date: paidDate, dueMode: 'fissa', paid: true, paidDate })
const due = (amount) => ({ type: 'saldo', amount, date: '10/12/2026', dueMode: 'fissa', paid: false })

const ORDERS = [
  order('1', '10/12/2025', 10, { deliveryDate: '10/01/2026', actualDeliveryDate: '14/01/2026', payments: [paid(100, '05/01/2026')] }),
  order('2', '10/03/2026', 20, { convertedFromQuote: true, payments: [paid(50, '10/03/2026'), due(70)] }),
  order('3', '10/03/2026', 5, { client: 'CLUB B', orderType: 'soci', status: 'IN PRODUZIONE' }),
  order('4', '10/04/2026', 90, { status: 'PREVENTIVO', lost: true }),
  order('5', '10/04/2026', 90, { status: 'ANNULLATO' }),
]

test('report annuale: ordini per data, incassi per data di incasso, consegne per consegna reale', () => {
  const r = annualReport(ORDERS, 2026)
  assert.equal(r.value, 250)
  assert.equal(r.growth, 150)
  assert.equal(r.collected, 150)
  assert.deepEqual([r.pending, r.residual], [70, 130])
  assert.deepEqual([r.orders, r.pieces, r.cancelled], [2, 20, 1])
  assert.deepEqual(r.clubs.map(c => [c.name, c.total]), [['CLUB A', 200], ['CLUB B', 50]])
  assert.deepEqual([r.institutional, r.soci], [200, 50])
  assert.equal(r.months[2], 250)
  assert.equal(r.prevMonths[11], 100)
  assert.equal(r.delivery.avg, 4)
  assert.deepEqual(r.quotes, { converted: 1, lost: 1, open: 0, rate: 50 })
})

test('report annuale: primo anno senza confronto', () => {
  const r = annualReport(ORDERS, 2025)
  assert.deepEqual([r.growth, r.prevMonths, r.delivery, r.quotes.rate], [null, null, null, null])
  assert.deepEqual(reportYears(ORDERS), [2026, 2025])
})

test('CSV ordini: totale calcolato, atteso e da pianificare solo sugli ordini confermati', () => {
  const rows = allOrdersRows(ORDERS)
  const row = (id) => rows.find(r => r[0] === id).slice(6)
  assert.deepEqual(row('2'), ['200.00', '50.00', '70.00', '80.00'])
  assert.deepEqual(row('4'), ['900.00', '0.00', '', ''])
  assert.deepEqual(row('5'), ['900.00', '0.00', '', ''])
})

test('report annuale: margine solo sugli ordini con spese, con copertura e fasi da verificare', () => {
  assert.equal(annualReport(ORDERS, 2026).margin, null)
  const none = annualReport(ORDERS, 2026, []).margin
  assert.deepEqual([none.total, none.coverage], [null, 0])
  const g = annualReport(ORDERS, 2026, [
    { id: '2', revenue: 200, cost: 90, development: 10, closed: false, emptyPhases: [{ name: 'Taglio', planned: 30 }] },
    { id: '1', revenue: 100, cost: 10, development: 0, closed: true, emptyPhases: [] }, // ordine del 2025: fuori
  ]).margin
  assert.deepEqual([g.total.profit, g.total.pct, g.total.orders, g.total.total, g.total.open], [110, 55, 1, 2, 1])
  assert.equal(g.coverage, 80)
  assert.equal(g.byClub['CLUB A'].profit, 110)
  assert.equal(g.byClub['CLUB B'], null)
  assert.deepEqual(g.toCheck, [{ id: '2', phases: ['Taglio'], planned: 30 }])
})
