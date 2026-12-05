import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildWorkspace, productionGroups, kitItems, analysisItems, designItems, APP_URLS } from '../src/lib/workspace.js'

const NOW = Date.parse('2026-12-05T12:00:00Z')

test('productionGroups: schede raggruppate per ordine, in corso finche\' l\'ordine non e\' chiuso', () => {
  const schede = [
    { id: 'a', code: 'S1', article: 'Polo', status: 'esecutiva', order: 'DU-2026-1', updatedAt: '2026-12-01' },
    { id: 'b', code: 'S2', article: 'Short', status: 'bozza', order: 'DU-2026-1', updatedAt: '2026-12-03' },
    { id: 'c', code: 'S3', article: 'Felpa', status: 'esecutiva', order: 'DU-2026-2', updatedAt: '2026-10-01' },
  ]
  const orders = [{ id: 'DU-2026-1', status: 'IN PRODUZIONE' }, { id: 'DU-2026-2', status: 'CONSEGNATO' }]
  const g = productionGroups(schede, orders)
  const g1 = g.find(x => x.title === 'Ordine DU-2026-1')
  assert.equal(g1.active, true)
  assert.equal(g1.detail, '2 schede · 1 esecutiva · 1 bozza')
  assert.equal(g1.children[0].title, 'Short') // piu' recente prima
  assert.equal(g1.url, `${APP_URLS.production}/schede?q=DU-2026-1`)
  assert.equal(g1.children[0].url, `${APP_URLS.production}/schede/b`)
  assert.equal(g.find(x => x.title === 'Ordine DU-2026-2').active, false)
})

test('productionGroups: schede senza ordine in corso solo se c\'e\' una bozza', () => {
  assert.equal(productionGroups([{ id: 'x', status: 'esecutiva' }])[0].active, false)
  assert.equal(productionGroups([{ id: 'x', status: 'bozza' }])[0].active, true)
})

test('productionGroups: ordine perso va nello storico', () => {
  const g = productionGroups([{ id: 'a', status: 'bozza', order: 'DU-9' }], [{ id: 'DU-9', status: 'PREVENTIVO', lost: true }])
  assert.equal(g[0].active, false)
})

test('kitItems: consegnato nello storico, il resto in corso', () => {
  const k = kitItems([
    { id: '1', projectName: 'Polo', status: 'preventivo', qty: '40' },
    { id: '2', name: 'Jacket', status: 'consegnato' },
    { id: '3', name: 'Short', status: null },
  ])
  assert.deepEqual(k.map(i => i.active), [true, false, true])
  assert.equal(k[0].detail, '40 pz stimati')
  assert.equal(k[2].status, 'Bozza')
  assert.equal(k[0].url, `${APP_URLS.kit}/?kit=1`)
})

test('analysisItems: recenti in corso, vecchie nello storico', () => {
  const a = analysisItems([{ id: '1', updatedAt: '2026-11-27' }, { id: '2', updatedAt: '2026-08-01' }], NOW)
  assert.deepEqual(a.map(i => i.active), [true, false])
})

test('buildWorkspace: divide e ordina per data', () => {
  const w = buildWorkspace({
    production: [{ id: 'a', status: 'bozza', order: 'DU-1', updatedAt: '2026-11-01' }],
    kits: [{ id: 'k', status: 'ordine', createdAt: '2026-12-01' }, { id: 'k2', status: 'consegnato', createdAt: '2026-06-01' }],
    analyses: [],
  }, [{ id: 'DU-1', status: 'CONFERMATO' }], NOW)
  assert.deepEqual(w.active.map(i => i.key), ['kit:k', 'ps:DU-1'])
  assert.deepEqual(w.history.map(i => i.key), ['kit:k2'])
})

test('buildWorkspace: risposta vuota', () => {
  assert.deepEqual(buildWorkspace({}), { active: [], history: [] })
})

test('designItems: da approvare in corso, approvate solo se recenti, link al progetto', () => {
  const d = designItems([
    { id: 'p1', title: 'Kit 2027', status: 'DA APPROVARE', revision: '02', articles: 3, pdf_count: 1, updated_at: '2026-06-01' },
    { id: 'p2', status: 'APPROVATO', updated_at: '2026-11-30' },
    { id: 'p3', status: 'APPROVATO', updated_at: '2026-06-01' },
  ], NOW)
  assert.deepEqual(d.map(i => i.active), [true, true, false])
  assert.equal(d[0].detail, 'rev. 02 · 3 articoli · 1 PDF')
  assert.equal(d[0].url, `${APP_URLS.design}/?progetto=p1`)
})
