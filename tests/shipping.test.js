import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shippingStatus, workingDaysBetween, courierAverages, shipmentRows, trackingUrl, normalizeCourier, isLateInTransit } from '../src/lib/shipping.js'

const order = (status, flags, deliveries, extra = {}) => ({
  id: 'DU-1', status, deliveries, ...extra,
  kits: [{ articles: flags.map((delivered, i) => ({ id: `a${i}`, delivered })) }],
})

test('stato: spedizione parziale resta Consegna parziale, anche dopo la consegna', () => {
  const d = [{ id: 'd1', date: '01/12/2026', articles: ['a0'], arrived: '03/12/2026' }]
  assert.deepEqual(shippingStatus(order('IN PRODUZIONE', [true, false], d)), { status: 'CONSEGNA PARZIALE', actualDeliveryDate: null })
  assert.equal(shippingStatus(order('CONSEGNA PARZIALE', [true, false], d)), null)
})

test('stato: tutto partito → Spedito, mai Consegnato senza le date di consegna', () => {
  const d = [{ id: 'd1', date: '01/12/2026', articles: ['a0'], arrived: '03/12/2026' }, { id: 'd2', date: '05/12/2026', articles: ['a1'] }]
  assert.deepEqual(shippingStatus(order('CONSEGNA PARZIALE', [true, true], d)), { status: 'SPEDITO', actualDeliveryDate: null })
})

test('stato: ultima consegna → Consegnato con la data dell\'ultimo arrivo', () => {
  const d = [{ id: 'd1', date: '01/12/2026', arrived: '09/12/2026' }, { id: 'd2', date: '05/12/2026', arrived: '07/12/2026' }]
  assert.deepEqual(shippingStatus(order('SPEDITO', [true, true], d)), { status: 'CONSEGNATO', actualDeliveryDate: '09/12/2026' })
  assert.equal(shippingStatus(order('CONSEGNATO', [true, true], d, { actualDeliveryDate: '09/12/2026' })), null)
})

test('stato: tolta una consegna, il Consegnato torna Spedito', () => {
  const d = [{ id: 'd1', date: '01/12/2026' }]
  assert.deepEqual(shippingStatus(order('CONSEGNATO', [true], d, { actualDeliveryDate: '03/12/2026' })), { status: 'SPEDITO', actualDeliveryDate: null })
})

test('stato: ordini senza spedizioni registrate, preventivi e annullati non si toccano', () => {
  assert.equal(shippingStatus(order('CONSEGNATO', [true], [])), null) // vecchio consegnato senza registro
  assert.equal(shippingStatus(order('ANNULLATO', [true], [{ id: 'd1', date: '01/12/2026', arrived: '02/12/2026' }])), null)
})

test('giorni lavorativi: il weekend non conta', () => {
  assert.equal(workingDaysBetween('04/12/2026', '07/12/2026'), 1) // ven → lun
  assert.equal(workingDaysBetween('2026-12-01', '2026-12-03'), 2)
  assert.equal(workingDaysBetween('03/12/2026', '03/12/2026'), 0)
  assert.equal(workingDaysBetween('05/12/2026', '01/12/2026'), null)
})

test('registro: ordini e campioni, medie per corriere senza le consegne a mano', () => {
  const orders = [order('SPEDITO', [true, true], [
    { id: 'd1', date: '01/12/2026', articles: ['a0'], courier: 'Bartolini', arrived: '03/12/2026' },
    { id: 'd2', date: '02/12/2026', articles: ['a1'], courier: 'BRT' },
  ], { client: 'TC Roma' }), order('PREVENTIVO', [], [{ id: 'x', date: '01/12/2026' }])]
  const samples = [{ id: 's1', shipped_date: '2026-12-01', delivery_date: '2026-12-07', carrier: 'UPS', items: [{}] },
                   { id: 's2', shipped_date: '2026-12-01', delivery_date: '2026-12-01', carrier: 'a mano', items: [] }]
  const rows = shipmentRows(orders, samples)
  assert.equal(rows.length, 4)
  assert.equal(rows.find(r => r.key === 'o:DU-1:d1').courier, 'BRT')
  assert.deepEqual(courierAverages(rows).map(a => [a.courier, a.avg]).sort(), [['BRT', 2], ['UPS', 4]])
})

test('in viaggio da più di 7 giorni: da controllare', () => {
  const today = new Date(2026, 11, 18)
  assert.equal(isLateInTransit({ shipped: '2026-12-10', arrived: '', courier: 'BRT' }, today), true)
  assert.equal(isLateInTransit({ shipped: '2026-12-11', arrived: '', courier: 'BRT' }, today), false)
  assert.equal(isLateInTransit({ shipped: '2026-12-01', arrived: '2026-12-03', courier: 'BRT' }, today), false)
})

test('tracking: link per BRT, SDA, UPS; niente per gli altri', () => {
  assert.match(trackingUrl('UPS', '1Z 999'), /tracknum=1Z999$/)
  assert.match(trackingUrl('bartolini', '123'), /brt\.it.*123$/)
  assert.match(trackingUrl('SDA', '283034H024263'), /poste\.it.*283034H024263$/)
  assert.equal(trackingUrl('Altro', '123'), null)
  assert.equal(normalizeCourier('Consegna a mano'), 'A mano')
})

test('stato: annullate tutte le spedizioni, l\'ordine si riapre In produzione', () => {
  assert.deepEqual(shippingStatus(order('CONSEGNA PARZIALE', [false, false], [])), { status: 'IN PRODUZIONE', actualDeliveryDate: null })
  assert.deepEqual(shippingStatus(order('SPEDITO', [false], [])), { status: 'IN PRODUZIONE', actualDeliveryDate: null })
  // annullata una di due: torna Consegna parziale
  assert.deepEqual(shippingStatus(order('CONSEGNATO', [true, false], [{ id: 'd1', date: '01/12/2026', arrived: '02/12/2026' }])), { status: 'CONSEGNA PARZIALE', actualDeliveryDate: null })
})
