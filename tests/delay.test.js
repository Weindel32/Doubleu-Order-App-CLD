import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deliveryPerformance } from '../src/lib/delay.js'

const o = (actual, delayCause = '', over = {}) => ({ status: 'CONSEGNATO', deliveryDate: '10/06/2026', actualDeliveryDate: actual, delayCause, ...over })

test('puntualità: il dato complessivo conta tutto, quello nostro esclude i ritardi del cliente', () => {
  const p = deliveryPerformance([o('10/06/2026'), o('14/06/2026', 'fornitore'), o('10/07/2026', 'cliente')])
  assert.deepEqual(p, { avg: 11, total: 3, onTime: 1, mild: 1, severe: 1, own: { avg: 2, total: 2, excluded: 1 } })
})

test('puntualità: causa cliente ma consegna in tempo resta nel conto', () => {
  assert.deepEqual(deliveryPerformance([o('08/06/2026', 'cliente')]).own, { avg: -2, total: 1, excluded: 0 })
})

test('puntualità: solo ritardi del cliente, ordini aperti o senza date', () => {
  assert.equal(deliveryPerformance([o('20/06/2026', 'cliente')]).own.avg, null)
  assert.equal(deliveryPerformance([o('20/06/2026', '', { status: 'SPEDITO' }), o(null)]), null)
})
