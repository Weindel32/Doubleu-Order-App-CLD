import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ordersOfClient, clientOrderGroups } from '../src/lib/clientStats.js'

const orders = [
  { id: 'DU-1', client: 'TC Vecchio Nome', clientId: 'c1' },  // collegato, nome non ancora allineato
  { id: 'DU-2', client: 'TC Nuovo Nome', clientId: 'c1' },
  { id: 'DU-3', client: 'tc nuovo  nome', clientId: null },   // non collegato, stesso nome
  { id: 'DU-4', client: 'TC Nuovo Nome', clientId: 'c2' },    // collegato a un altro cliente
  { id: 'DU-5', client: 'Altro Club', clientId: null },
]

test('ordersOfClient: gli ordini collegati restano del cliente anche dopo una rinomina', () => {
  const ids = ordersOfClient({ id: 'c1', name: 'TC Nuovo Nome' }, orders).map(o => o.id)
  assert.deepEqual(ids, ['DU-1', 'DU-2', 'DU-3'])
})

test('ordersOfClient: senza id (nome solo negli ordini) conta solo i non collegati', () => {
  assert.deepEqual(ordersOfClient({ name: 'Altro Club' }, orders).map(o => o.id), ['DU-5'])
})

test('clientOrderGroups: separa collegati e da collegare', () => {
  const { linked, textMatch } = clientOrderGroups({ id: 'c1', name: 'TC Nuovo Nome' }, orders)
  assert.deepEqual(linked.map(o => o.id), ['DU-1', 'DU-2'])
  assert.deepEqual(textMatch.map(o => o.id), ['DU-3'])
})
