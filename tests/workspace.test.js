import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildWorkspace, productionRow, kitRow, designRow, APP_URLS } from '../src/lib/workspace.js'

const NOW = Date.parse('2026-12-05T12:00:00Z')

test('productionRow: una riga con l\'ordine aperto, il suo stato e il link alle sue schede', () => {
  const r = productionRow([
    { id: 'a', status: 'esecutiva', order: 'DU-2026-1', updatedAt: '2026-12-01' },
    { id: 'b', status: 'bozza', order: 'DU-2026-1', updatedAt: '2026-12-03' },
    { id: 'c', status: 'esecutiva', order: 'DU-2026-2', updatedAt: '2026-10-01' },
  ], [{ id: 'DU-2026-1', status: 'CONSEGNA PARZIALE' }, { id: 'DU-2026-2', status: 'CONSEGNATO' }])
  assert.equal(r.title, 'Ordine DU-2026-1')
  assert.equal(r.status, 'CONSEGNA PARZIALE')
  assert.equal(r.detail, '1 ordine chiuso')
  assert.equal(r.date, '2026-12-03')
  assert.equal(r.url, `${APP_URLS.production}/schede?q=DU-2026-1`)
  assert.equal(r.active, true)
})

test('productionRow: piu\' ordini aperti portano all\'app, niente schede niente riga', () => {
  const r = productionRow([{ id: 'a', order: 'DU-1' }, { id: 'b', order: 'DU-2' }], [])
  assert.equal(r.title, 'Ordini DU-1, DU-2')
  assert.equal(r.url, APP_URLS.production)
  assert.equal(productionRow([], []), null)
})

test('productionRow: solo ordini chiusi o persi -> niente in corso', () => {
  const r = productionRow([{ id: 'a', status: 'bozza', order: 'DU-9' }], [{ id: 'DU-9', status: 'PREVENTIVO', lost: true }])
  assert.equal(r.active, false)
  assert.equal(r.title, 'Niente in corso')
})

test('kitRow: i kit dello stesso ordine in una riga sola', () => {
  const kits = ['Polo', 'Tuta', 'Hoodie', 'Donna', 'Uomo'].map((n, i) => ({ id: String(i), name: n, status: 'ordine', order: 'DU-2026-1625', createdAt: '2026-09-25' }))
  const r = kitRow([...kits, { id: 'x', status: 'consegnato', order: 'DU-2025-1' }], [{ id: 'an', updatedAt: '2026-11-27' }], NOW)
  assert.equal(r.title, '5 kit · ordine DU-2026-1625')
  assert.equal(r.status, 'Ordine')
  assert.equal(r.detail, '1 analisi ordine · 1 consegnato')
  assert.equal(r.url, APP_URLS.kit)
  assert.equal(r.active, true)
})

test('kitRow: un solo kit aperto si apre direttamente', () => {
  const r = kitRow([{ id: 'k1', status: 'preventivo' }], [], NOW)
  assert.equal(r.title, '1 kit')
  assert.equal(r.status, 'Preventivo')
  assert.equal(r.url, `${APP_URLS.kit}/?kit=k1`)
})

test('designRow: da approvare, approvate recenti, link diretto se e\' una', () => {
  const one = designRow([{ id: 'p1', title: 'Kit 2027', status: 'DA APPROVARE', updated_at: '2026-06-01' }], NOW)
  assert.equal(one.title, 'Kit 2027')
  assert.equal(one.status, 'Da approvare')
  assert.equal(one.url, `${APP_URLS.design}/?progetto=p1`)
  const mix = designRow([
    { id: 'p1', status: 'DA APPROVARE' },
    { id: 'p2', status: 'APPROVATO', updated_at: '2026-11-30' },
    { id: 'p3', status: 'APPROVATO', updated_at: '2026-06-01' },
  ], NOW)
  assert.equal(mix.title, '2 schede')
  assert.equal(mix.status, null)
  assert.equal(mix.detail, '1 da approvare · 1 approvata in passato')
  assert.equal(mix.url, APP_URLS.design)
})

test('buildWorkspace: una riga per app, prima quelle in corso', () => {
  const rows = buildWorkspace({
    production: [{ id: 'a', order: 'DU-1' }],
    kits: [{ id: 'k', status: 'ordine', order: 'DU-2' }],
    design: [{ id: 'd', status: 'APPROVATO', updated_at: '2026-01-01' }],
  }, [{ id: 'DU-1', status: 'CONSEGNATO' }], NOW)
  assert.deepEqual(rows.map(r => [r.app, r.active]), [['kit', true], ['production', false], ['design', false]])
  assert.deepEqual(buildWorkspace({}), [])
})
