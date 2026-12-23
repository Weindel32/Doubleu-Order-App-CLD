import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildShipEmail, rowPieces } from '../api/ship-notice-email.js'
import { orderNotice, sampleNotice, noticeText, noticeLinks } from '../src/lib/shipNotice.js'

const order = { id: 'DU-2026-1632', clientContact: 'Mario Rossi', clientPhone: '333 123 4567', clientEmail: 'mario@club.it', clientCountry: 'Italia' }
const delivery = { date: '18/12/2026', courier: 'SDA', tracking: '283034H024263', packages: 2 }

test('avviso ordine: corriere, colli, numero e link Poste', () => {
  const t = noticeText(orderNotice(order, delivery))
  assert.match(t, /^Ciao Mario,/)
  assert.match(t, /ordine DOUBLEU DU-2026-1632 è partito il 18\/12\/2026 con SDA \(2 colli\)/)
  assert.match(t, /Numero di spedizione: 283034H024263/)
  assert.match(t, /poste\.it.*283034H024263/)
})

test('avviso: link WhatsApp con +39 ed email del cliente', () => {
  const l = noticeLinks(orderNotice(order, delivery))
  assert.match(l.whatsapp, /^https:\/\/wa\.me\/393331234567\?text=/)
  assert.equal(l.email, 'mario@club.it')
  assert.equal(noticeLinks(orderNotice({ ...order, clientEmail: 'mario club.it' }, delivery)).email, null)
  assert.equal(noticeLinks(orderNotice({ ...order, clientPhone: '', clientEmail: '' }, delivery)).whatsapp, null)
})

test('avviso estero in inglese; consegna a mano senza corriere', () => {
  const en = noticeText(orderNotice({ ...order, clientCountry: 'France' }, { ...delivery, courier: 'UPS', tracking: '1Z9', packages: 1 }))
  assert.match(en, /your DOUBLEU order DU-2026-1632 was shipped on 18\/12\/2026 with UPS \(1 parcel\)/)
  const hand = noticeText(orderNotice(order, { date: '18/12/2026', courier: 'A mano' }))
  assert.doesNotMatch(hand, /con A mano|Numero di spedizione/)
})

test('avviso campioni: contatto dal prospect', () => {
  const sh = { prospect_id: 7, shipped_date: '2026-11-19', carrier: 'SDA', tracking: 'X1' }
  const n = sampleNotice(sh, [], [{ id: 7, name: 'Fiori TC', contact_name: 'Luca Bianchi', contact_phone: '3401112222', country: 'Italia' }])
  assert.match(noticeText(n), /^Ciao Luca,\ni campioni DOUBLEU sono partiti il 19\/11\/2026 con SDA/)
  assert.match(noticeLinks(n).whatsapp, /wa\.me\/393401112222/)
})

test('email di spedizione: dettagli, pulsante tracking e testo escapato', () => {
  const n = orderNotice({ ...order, clientContact: '<Mario>' }, { ...delivery, id: 'd1' })
  assert.deepEqual(n.send, { kind: 'ordine', orderId: 'DU-2026-1632', deliveryId: 'd1' })
  const { html, text } = buildShipEmail(n)
  assert.match(html, /Segui la spedizione/)
  assert.match(html, /283034H024263/)
  assert.match(html, /&lt;Mario&gt;/)
  assert.doesNotMatch(html, /<Mario>/)
  assert.match(text, /Numero di spedizione: 283034H024263/)
  const copy = buildShipEmail(n, { to: 'mario@club.it', at: '19/12/2026 10:00' })
  assert.match(copy.html, /Copia d'archivio/)
})

test('WhatsApp: stile DOUBLEU con barra di avanzamento, tracking e link', async () => {
  const { whatsappText } = await import('../src/lib/shipNotice.js')
  const t = whatsappText(orderNotice({ ...order, client: 'Snauwaert S.R.L.' }, delivery))
  assert.match(t, /^\*D O U B L E U\*\n_Avviso di spedizione_\n\nGentile Mario,\nil vostro ordine \*DU-2026-1632\* per Snauwaert S\.R\.L\. è partito il 18 dicembre dal nostro laboratorio ed è in viaggio verso di voi con SDA\./)
  assert.match(t, /● \*Spedito\*  ───  ○ Consegnato/)
  assert.match(t, /Numero di spedizione: ```283034H024263```\nPotete seguirla qui:\nhttps:\/\/www\.poste\.it/)
  assert.match(decodeURIComponent(noticeLinks(orderNotice(order, delivery)).whatsapp), /D O U B L E U/)
})

test('registro avvisi: ultimo invio per spedizione di ordine o campioni', async () => {
  const { lastNotice } = await import('../src/lib/shipNotices.js')
  const list = [
    { kind: 'ordine', order_id: 'DU-1', delivery_id: 'd2', recipient: 'b@x.it', sent_at: '2026-12-19T10:00:00Z' },
    { kind: 'ordine', order_id: 'DU-1', delivery_id: 'd1', recipient: 'a@x.it', sent_at: '2026-12-18T10:00:00Z' },
    { kind: 'campioni', sample_id: 's1', recipient: 'c@x.it', sent_at: '2026-12-17T10:00:00Z' },
  ]
  assert.equal(lastNotice(list, { kind: 'ordine', orderId: 'DU-1', deliveryId: 'd1' }).recipient, 'a@x.it')
  assert.equal(lastNotice(list, { kind: 'campioni', sampleId: 's1' }).recipient, 'c@x.it')
  assert.equal(lastNotice(list, { kind: 'ordine', orderId: 'DU-1', deliveryId: 'd9' }), null)
})

test('email di spedizione: i pezzi sono quelli delle taglie, senza la quantità prevista', () => {
  assert.equal(rowPieces({ sizes_adult: { XS: 2, S: 4, M: 4, L: 4, XL: 2, XXL: 0, __qty: 16 }, sizes_kids: {} }), 16)
  assert.equal(rowPieces({ sizes_adult: { S: 3, M: 5, L: 5, XL: 5, XXL: 3, __qty: 38 }, sizes_kids: { 8: 3, 10: 3, 12: 3, 14: 4, 16: 4 } }), 38)
  assert.equal(rowPieces({ sizes_adult: { __uni: 20, __qty: 20 }, sizes_kids: null }), 20)
  assert.equal(rowPieces({ sizes_adult: null, sizes_kids: null }), 0)
})
