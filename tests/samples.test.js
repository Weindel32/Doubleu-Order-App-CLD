import { test } from 'node:test'
import assert from 'node:assert/strict'
import { needsFollowUp, addDaysISO, todayISO, sampleOutstanding, sampleInvested, returnPending, withReturnedDate, withItemReturned } from '../src/utils/samples.js'
import { assembleShipments } from '../src/lib/orderModel.js'

const old = addDaysISO(todayISO(), -30)
const base = (extra) => ({
  shipped_date: old, delivery_date: old, return_required: true,
  items: [{ quantity: 6 }, { quantity: 6 }, { quantity: 6 }],
  ...extra,
})

test('set misure rientrato: non va sollecitato anche con capi in attesa', () => {
  assert.equal(needsFollowUp(base({ purpose: 'misurazione', returned_date: addDaysISO(todayISO(), -5) })), false)
})

test('set misure con tutti i capi rientrati: non va sollecitato', () => {
  const sh = base({ purpose: 'misurazione' })
  sh.items = sh.items.map(it => ({ ...it, returned: true }))
  assert.equal(needsFollowUp(sh), false)
})

test('set misure non ancora rientrato: si sollecita come prima', () => {
  assert.equal(needsFollowUp(base({ purpose: 'misurazione' })), true)
})

test('campione commerciale rientrato ma senza esito: si sollecita ancora', () => {
  assert.equal(needsFollowUp(base({ purpose: 'valutazione', returned_date: addDaysISO(todayISO(), -5) })), true)
})

const row = (extra) => ({
  return_required: true, returned_date: '2026-12-22', shipping_cost: 10,
  sample_items: [{ quantity: 1, unit_cost: 20, returned: false }, { quantity: 2, unit_cost: 15, returned: false }],
  ...extra,
})

test('data di rientro senza spunte: la merce non conta più come fuori', () => {
  const [sh] = assembleShipments([row()])
  assert.ok(sh.items.every(it => it.returned))
  assert.equal(sampleOutstanding(sh), 0)
  assert.equal(sampleInvested(sh), 10)
})

test('senza data o a fondo perduto le spunte non si toccano', () => {
  assert.equal(sampleInvested(assembleShipments([row({ returned_date: null })])[0]), 60)
  assert.equal(sampleInvested(assembleShipments([row({ return_required: false })])[0]), 60)
  assert.equal(sampleInvested(assembleShipments([row({ omaggio: true })])[0]), 60)
})

test('la data spunta tutti gli articoli, toglierla li riapre', () => {
  const sh = withReturnedDate({ items: [{}, {}], returned_date: '' }, '2026-12-22')
  assert.ok(sh.items.every(it => it.returned))
  assert.ok(withReturnedDate(sh, '').items.every(it => !it.returned))
})

test('le spunte aggiornano la data: ultima spunta oggi, spunta tolta nessuna data', () => {
  const uno = withItemReturned({ return_required: true, items: [{}, {}], returned_date: '' }, 0, true)
  assert.equal(uno.returned_date, '')
  assert.ok(returnPending(uno))
  const tutti = withItemReturned(uno, 1, true)
  assert.equal(tutti.returned_date, todayISO())
  const riaperto = withItemReturned({ ...tutti, returned_date: '2026-12-22' }, 0, false)
  assert.equal(riaperto.returned_date, '')
  assert.ok(returnPending(riaperto))
})
