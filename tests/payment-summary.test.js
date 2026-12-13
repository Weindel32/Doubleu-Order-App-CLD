import { test } from 'node:test'
import assert from 'node:assert/strict'
import { orderTotal, paymentSummary } from '../src/utils/helpers.js'

const art = (price, adult, kids = {}) => ({ price, sizes: { adult, kids }, discountType: 'percentuale', discountValue: 0, omaggio: 0 })
const base = { ivaEnabled: true, ivaRate: 22, shipping: 0, discountMode: 'ordine', discountType: 'percentuale', discountValue: 0, pricingMode: 'singolo' }

test('ordine pagato per intero non resta da incassare per la virgola mobile (CT Acquaviva, 1.205,36)', () => {
  const o = { ...base, kits: [{ articles: [art(38, { L: 2, M: 4, S: 4, XS: 3 }, { 8: 8, 10: 4, 12: 1 })] }], payments: [{ paid: true, amount: 1205.36 }] }
  assert.equal(orderTotal(o), 1205.36)
  assert.equal(paymentSummary(o).residual, 0)
})

test("l'IVA si arrotonda al centesimo (Snauwaert, 1.319,72 pagati in due rate)", () => {
  const A = (p, s) => art(p, s)
  const r1 = { L: 3, M: 3, S: 1, XL: 3 }, r2 = { L: 2, M: 2, XL: 2, XXL: 2 }, r3 = { L: 2, M: 2, XL: 2 }, r4 = { L: 3, M: 3, XL: 3 }
  const o = { ...base, kits: [{ articles: [A(8.98, { L: 2, M: 2, S: 2, XL: 2 }), A(8.02, r1), A(19, r2), A(8.02, r1), A(19, r2), A(14.81, r3), A(7.36, r4), A(14.81, r3), A(8.02, r1), A(14.81, r3), A(7.36, r4), A(7.36, r4)] }],
    payments: [{ paid: true, amount: 808.86 }, { paid: true, amount: 510.86 }] }
  assert.equal(orderTotal(o), 1319.72)
  assert.deepEqual(paymentSummary(o), { total: 1319.72, paid: 1319.72, pending: 0, residual: 0 })
})

test('un residuo vero resta visibile', () => {
  const o = { ...base, ivaEnabled: false, kits: [{ articles: [art(100, { M: 1 })] }], payments: [{ paid: true, amount: 99.5 }] }
  assert.equal(paymentSummary(o).residual, 0.5)
})
