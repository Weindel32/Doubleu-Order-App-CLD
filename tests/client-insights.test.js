import { test } from 'node:test'
import assert from 'node:assert/strict'
import { revenueByYear, orderRhythm, topModels } from '../src/lib/clientInsights.js'

const art = (sp, description, M = 0, extra = {}) => ({ sp, description, category: 'T-Shirt', price: 10, sizes: { adult: { M }, kids: {}, uni: 0 }, ...extra })
const ord = (date, status, articles, extra = {}) => ({ id: date, date, status, pricingMode: 'singolo', kits: [{ articles }], shipping: 0, ...extra })

test('fatturato per anno: solo confermati, anni vuoti in mezzo a zero', () => {
  const r = revenueByYear([
    ord('10/03/2024', 'CONSEGNATO', [art('A', 'x', 10)]),
    ord('10/03/2026', 'CONFERMATO', [art('A', 'x', 5)]),
    ord('11/03/2026', 'PREVENTIVO', [art('A', 'x', 99)]),
    ord('12/03/2026', 'ANNULLATO', [art('A', 'x', 99)]),
  ])
  assert.deepEqual(r.map(y => [y.year, y.orders]), [[2026, 1], [2025, 0], [2024, 1]])
  assert.equal(r[0].total, 50)
  assert.equal(r[2].total, 100)
})

test('ritmo: mediana degli intervalli, ritardo oltre la tolleranza', () => {
  const os = ['01/01/2025', '01/04/2025', '01/07/2025'].map(d => ord(d, 'CONSEGNATO', []))
  const r = orderRhythm(os, new Date(2025, 11, 1))
  assert.equal(r.count, 3)
  assert.ok(r.typical >= 90 && r.typical <= 91)
  assert.equal(r.late, true)
  assert.equal(orderRhythm(os, new Date(2025, 8, 1)).late, false)
})

test('ritmo: con due ordini niente stima, un intervallo non è un ritmo', () => {
  const r = orderRhythm(['01/01/2024', '01/05/2026'].map(d => ord(d, 'CONSEGNATO', [])), new Date(2026, 5, 1))
  assert.equal(r.typical, null)
  assert.equal(r.late, false)
})

test('ritmo: con un solo ordine niente stima', () => {
  const r = orderRhythm([ord('01/01/2025', 'CONSEGNATO', [])], new Date(2025, 0, 11))
  assert.equal(r.typical, null)
  assert.equal(r.sinceLast, 10)
  assert.equal(orderRhythm([], new Date()), null)
})

test('modelli: codici scritti in modi diversi sono lo stesso modello', () => {
  const r = topModels([
    ord('01/01/2025', 'CONSEGNATO', [art('DUSP 05', 'Pantalone', 10), art('', 'Polo', 3)]),
    ord('01/02/2025', 'CONSEGNATO', [art('dusp05', 'pantalone felpa', 4)]),
    ord('01/03/2025', 'PREVENTIVO', [art('DUSP05', 'x', 100)]),
  ])
  assert.equal(r[0].pieces, 14)
  assert.equal(r[0].orders, 2)
  assert.equal(r[1].label, 'Polo')
})

test('modelli: prezzo per kit senza taglie conta i kit da produrre', () => {
  const o = { id: 'k', date: '01/01/2025', status: 'CONFERMATO', pricingMode: 'kit', kitQuantity: 20, kits: [{ quantity: 20, omaggio: 2, articles: [art('A', 'Polo')] }] }
  assert.equal(topModels([o])[0].pieces, 22)
})
