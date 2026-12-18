import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyDeliveryUpdate, statusAfterShipping } from '../src/utils/helpers.js'
import { assembleOrders } from '../src/lib/orderModel.js'

const order = {
  id: 'DU-1', status: 'CONSEGNA PARZIALE', shippedDate: null, deliveries: [],
  kits: [{ articles: [
    { id: 'a1', description: 'Polo', delivered: false, notes: 'non salvata' },
    { id: 'a2', description: 'Felpa', delivered: false },
    { id: 'tmp', description: 'Nuovo', delivered: false },
  ] }],
}

test('spedizione: segna spediti solo gli articoli registrati e tiene le modifiche locali', () => {
  const next = { id: 'DU-1', status: 'CONSEGNA PARZIALE', shippedDate: '26/11/2026',
    deliveries: [{ id: 'd1', date: '26/11/2026', articles: ['a1'] }],
    kits: [{ articles: [{ id: 'a1', delivered: true }, { id: 'a2', delivered: false }] }] }
  const out = applyDeliveryUpdate(order, next)
  const arts = out.kits[0].articles
  assert.deepEqual(arts.map(a => a.delivered), [true, false, false])
  assert.equal(arts[0].notes, 'non salvata')
  assert.equal(out.shippedDate, '26/11/2026')
  assert.equal(out.deliveries.length, 1)
})

test('spedizione: un altro ordine resta invariato', () => {
  const other = { ...order, id: 'DU-2' }
  assert.equal(applyDeliveryUpdate(other, { id: 'DU-1', kits: [] }), other)
})

test('spedizione: il registro arriva dal database, vuoto se assente', () => {
  const [o] = assembleOrders([{ id: 'DU-1', date: '01/01/2026' }], [], [], [])
  assert.deepEqual(o.deliveries, [])
  const [p] = assembleOrders([{ id: 'DU-1', date: '01/01/2026', deliveries: [{ id: 'd1', date: '26/11/2026', articles: [] }] }], [], [], [])
  assert.equal(p.deliveries[0].date, '26/11/2026')
})

test('spedizione: aggiornare solo il registro (data di arrivo) non tocca articoli e stato', () => {
  const done = { ...order, kits: [{ articles: [{ id: 'a1', delivered: true }] }] }
  const out = applyDeliveryUpdate(done, { id: 'DU-1', deliveries: [{ id: 'd1', date: '26/11/2026', arrived: '30/11/2026', articles: ['a1'] }] })
  assert.equal(out.status, 'CONSEGNA PARZIALE')
  assert.equal(out.kits[0].articles[0].delivered, true)
  assert.equal(out.deliveries[0].arrived, '30/11/2026')
})

const withArts = (status, flags, extra = {}) => ({ id: 'DU-1', status, ...extra, kits: [{ articles: flags.map((d, i) => ({ id: `a${i}`, delivered: d })) }] })

test('stato: spedito tutto = CONSEGNATO subito, consegna reale il giorno della spedizione', () => {
  assert.deepEqual(statusAfterShipping(withArts('IN PRODUZIONE', [true, true]), { date: '18/12/2026' }), { status: 'CONSEGNATO', actualDeliveryDate: '18/12/2026' })
  assert.deepEqual(statusAfterShipping(withArts('CONSEGNA PARZIALE', [true, true]), { date: '18/12/2026' }), { status: 'CONSEGNATO', actualDeliveryDate: '18/12/2026' })
  assert.equal(statusAfterShipping(withArts('CONSEGNATO', [true, true]), { date: '18/12/2026' }), null)
})

test('stato: spedito in parte = consegna parziale; un CONSEGNATO non torna indietro registrando', () => {
  assert.deepEqual(statusAfterShipping(withArts('CONFERMATO', [true, false]), { date: '18/12/2026' }), { status: 'CONSEGNA PARZIALE', actualDeliveryDate: null })
  assert.equal(statusAfterShipping(withArts('CONSEGNA PARZIALE', [true, false]), { date: '18/12/2026' }), null)
  assert.equal(statusAfterShipping(withArts('CONSEGNATO', [true, false]), { date: '18/12/2026' }), null)
})

test('stato: annullare una spedizione riapre l\'ordine chiuso', () => {
  assert.deepEqual(statusAfterShipping(withArts('CONSEGNATO', [true, false]), { removed: true }), { status: 'CONSEGNA PARZIALE', actualDeliveryDate: null })
  assert.deepEqual(statusAfterShipping(withArts('CONSEGNATO', [false, false]), { removed: true }), { status: 'IN PRODUZIONE', actualDeliveryDate: null })
  assert.deepEqual(statusAfterShipping(withArts('CONSEGNA PARZIALE', [false]), { removed: true }), { status: 'IN PRODUZIONE', actualDeliveryDate: null })
})
