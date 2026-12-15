import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setExtraProducts, allProducts, catalogUnavailable, PRODUCT_CATALOG } from '../src/data/productCatalog.js'
import { searchArticles, findCatalogByCode } from '../api/_mcp-logic.js'

test('gli articoli di Kit Builder si aggiungono alla lista fissa', () => {
  setExtraProducts([{ code: 'LS425', description: 'T-Shirt Montecarlo', category: 'T-Shirt Bsc', unavailable: { adult: ['XS'] } }])
  assert.equal(allProducts().length, PRODUCT_CATALOG.length + 1)
  assert.equal(findCatalogByCode('ls 425')?.description, 'T-Shirt Montecarlo')
  assert.ok(searchArticles('montecarlo').some(p => p.codice === 'LS425'))
  assert.deepEqual(catalogUnavailable('LS425'), { adult: ['XS'] })
  setExtraProducts([])
})

test('per i codici della lista fissa comanda la lista', () => {
  setExtraProducts([
    { code: 'LS 427', description: 'Altro nome', category: 'T-Shirt Bsc' },
    { code: 'LS425', description: 'T-Shirt Montecarlo', category: 'T-Shirt Bsc' },
    { code: 'LS425', description: 'T-Shirt Montecarlo', category: 'T-Shirt Bsc' },
    { code: 'X1', description: '', category: 'Polo' },
  ])
  assert.equal(allProducts().length, PRODUCT_CATALOG.length + 1)
  assert.equal(findCatalogByCode('LS427').description, 'T-Shirt Imola Uomo')
  assert.deepEqual(catalogUnavailable('LS427'), { kids: ['6', '10', '14'], adult: ['XS'] })
  setExtraProducts([])
  assert.equal(findCatalogByCode('LS425'), null)
})

test('la descrizione per il cliente sostituisce quella della lista fissa', () => {
  setExtraProducts([
    { code: 'LS427', description: 'T-Shirt Tecnica', category: 'T-Shirt Bsc', client_description: true },
    { code: 'LS6554', description: 'T-Shirt Cotone Bianca', category: 'T-Shirt Cot', client_description: true },
    { code: 'LS6554', description: 'T-Shirt Cotone Colorata', category: 'T-Shirt Cot', client_description: true },
  ])
  assert.equal(allProducts().length, PRODUCT_CATALOG.length)
  const ls427 = allProducts().filter(p => p.code === 'LS427')
  assert.equal(ls427.length, 1)
  assert.equal(ls427[0].description, 'T-Shirt Tecnica')
  assert.deepEqual(catalogUnavailable('LS427'), { kids: ['6', '10', '14'], adult: ['XS'] })
  const ls6554 = allProducts().filter(p => p.code === 'LS6554')
  assert.deepEqual(ls6554.map(p => p.description), ['T-Shirt Cotone Bianca', 'T-Shirt Cotone Colorata'])
  assert.ok(ls6554.every(p => p.category === 'T-Shirt Bsc'))
  setExtraProducts([])
  assert.equal(findCatalogByCode('LS427').description, 'T-Shirt Imola Uomo')
})
