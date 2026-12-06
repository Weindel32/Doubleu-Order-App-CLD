import { test } from 'node:test'
import assert from 'node:assert/strict'
import { needsFollowUp, addDaysISO, todayISO } from '../src/utils/samples.js'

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
