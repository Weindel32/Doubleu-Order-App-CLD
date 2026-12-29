import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyPaymentToggle } from '../src/utils/payments.js'

const order = { id: 'DU-1', payments: [
  { id: 'a', type: 'Acconto', amount: 100, paid: false, paidDate: null, invoiceNumber: 'FPR 1/26' },
  { id: 'b', type: 'Saldo', amount: 200, paid: false, paidDate: null, invoiceNumber: '' },
] }

test('segnare un incasso scrive data e fattura solo su quella rata', () => {
  const next = applyPaymentToggle(order, 'b', true, '20/12/2026', ' FPR 2/26 ')
  assert.deepEqual(next.payments[0], order.payments[0])
  assert.equal(next.payments[1].paid, true)
  assert.equal(next.payments[1].paidDate, '20/12/2026')
  assert.equal(next.payments[1].invoiceNumber, 'FPR 2/26')
  assert.equal(order.payments[1].paid, false)
})

test('fattura vuota conserva il numero gia\' registrato', () => {
  assert.equal(applyPaymentToggle(order, 'a', true, '20/12/2026', '').payments[0].invoiceNumber, 'FPR 1/26')
})

test('togliere l\'incasso azzera la data e conserva la fattura', () => {
  const paid = applyPaymentToggle(order, 'a', true, '20/12/2026', 'FPR 9/26')
  const p = applyPaymentToggle(paid, 'a', false).payments[0]
  assert.equal(p.paid, false)
  assert.equal(p.paidDate, null)
  assert.equal(p.invoiceNumber, 'FPR 9/26')
})
