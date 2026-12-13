import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fillClientContacts } from '../src/lib/orderModel.js'

const clients = [
  { id: 'c1', email: 'club@esempio.it', phone: '+39 333 0000000', address: null, city: 'Acquaviva delle fonti', contact: 'Referente Club' },
]

test('campi vuoti dell\'ordine presi dall\'anagrafica', () => {
  const [o] = fillClientContacts([{ id: 'DU-1', clientId: 'c1', clientEmail: '', clientPhone: '', clientAddress: '', clientCity: 'Acquaviva delle fonti', clientContact: '' }], clients)
  assert.equal(o.clientEmail, 'club@esempio.it')
  assert.equal(o.clientPhone, '+39 333 0000000')
  assert.equal(o.clientContact, 'Referente Club')
  assert.equal(o.clientAddress, '')   // vuoto anche in anagrafica
})

test('i campi già scritti nell\'ordine restano i suoi', () => {
  const [o] = fillClientContacts([{ id: 'DU-2', clientId: 'c1', clientEmail: 'altro@esempio.it', clientPhone: ' ', clientContact: 'Altro' }], clients)
  assert.equal(o.clientEmail, 'altro@esempio.it')
  assert.equal(o.clientContact, 'Altro')
  assert.equal(o.clientPhone, '+39 333 0000000')
})

test('ordine senza cliente collegato o cliente sconosciuto: invariato', () => {
  const a = { id: 'DU-3', clientId: null, clientEmail: '' }
  const b = { id: 'DU-4', clientId: 'cX', clientEmail: '' }
  const out = fillClientContacts([a, b], clients)
  assert.equal(out[0], a); assert.equal(out[1], b)
})
