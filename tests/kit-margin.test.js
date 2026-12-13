import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aggregateKitMargins, marginLine, marginNote, pct } from '../src/lib/kitMargin.js'

const res = (ricavoNetto, utile, cons, at = '2026-12-01T10:00:00Z') => ({ v: 1, ricavoNetto, utile, margine: utile / ricavoNetto, consuntivo: cons == null ? null : { utile: cons }, calcolatoIl: at })

test('somma i kit dello stesso ordine: utile totale / ricavo totale', () => {
  const m = aggregateKitMargins([
    { order: 'DU-1', risultato: res(1000, 500) },
    { order: 'DU-1', risultato: res(3000, 900, null, '2026-12-05T10:00:00Z') },
    { order: 'DU-2', risultato: res(200, 50) },
  ])
  assert.equal(m['DU-1'].margin, 1400 / 4000)
  assert.equal(m['DU-1'].kits, 2)
  assert.equal(m['DU-1'].updatedAt, '2026-12-05T10:00:00Z')
  assert.equal(m['DU-2'].margin, 0.25)
  assert.equal(marginLine(m['DU-1']), 'Margine 35,0%')
})

test('consuntivo solo se tutti i kit con risultato ce l\'hanno', () => {
  const tutti = aggregateKitMargins([{ order: 'A', risultato: res(1000, 400, 300) }, { order: 'A', risultato: res(1000, 600, 500) }])
  assert.equal(tutti.A.cons, 0.4)
  assert.equal(marginLine(tutti.A), 'Margine 50,0% · consuntivo 40,0%')
  const misto = aggregateKitMargins([{ order: 'A', risultato: res(1000, 400, 300) }, { order: 'A', risultato: res(1000, 600) }])
  assert.equal(misto.A.cons, null)
})

test('kit senza risultato: parziale, o nessun margine', () => {
  const p = aggregateKitMargins([{ order: 'A', risultato: res(1000, 400) }, { order: 'A', risultato: null }])
  assert.equal(p.A.margin, 0.4)
  assert.match(marginLine(p.A), /parziale, 1 kit su 2/)
  assert.match(marginNote(p.A), /1 kit ancora da risalvare/)
  const n = aggregateKitMargins([{ order: 'A' }, { order: 'A', risultato: { v: 1 } }])
  assert.equal(n.A.margin, null)
  assert.equal(marginLine(n.A), null)
  assert.match(marginNote(n.A), /I 2 kit collegati non hanno ancora il margine/)
})

test('righe senza ordine e ricavo zero', () => {
  const m = aggregateKitMargins([{ order: '', risultato: res(1, 1) }, { order: null }, { order: 'Z', risultato: res(0, -50) }])
  assert.deepEqual(Object.keys(m), ['Z'])
  assert.equal(m.Z.margin, null)
  assert.equal(pct(null), '—')
  assert.equal(marginLine(undefined), null)
})

test('nota con data italiana', () => {
  const m = aggregateKitMargins([{ order: 'A', risultato: res(100, 50, null, '2026-12-13T09:00:00Z') }])
  assert.equal(marginNote(m.A), 'Da Kit Builder · aggiornato il 13/12/2026')
})
