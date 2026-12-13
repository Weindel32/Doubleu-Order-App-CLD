import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planDraft, planProblem, planToPayments } from '../src/utils/payments.js'

const start = new Date(2026, 11, 13)

test("piano: saldo all'ordine e' una rata unica ancorata alla conferma", () => {
  const d = planDraft({ scheme: 'ordine', total: 1200, startDate: start })
  assert.equal(d.length, 1)
  assert.deepEqual([d[0].type, d[0].amount, d[0].dueMode], ['saldo', 1200, 'ordine'])
  const [p] = planToPayments(d, 1)
  assert.equal(p.date, '13/12/2026')
  assert.equal(p.note, 'Saldo all’ordine')
})

test("piano: rateizzato copre il totale al centesimo, una rata ogni 30 giorni", () => {
  const d = planDraft({ scheme: 'rate', total: 737.5, startDate: start, parts: 3 })
  assert.deepEqual(d.map(r => r.amount), [245.83, 245.83, 245.84])
  assert.deepEqual(d.map(r => r.type), ['intermedio', 'intermedio', 'saldo'])
  const rows = planToPayments(d, 1)
  assert.deepEqual(rows.map(r => r.date), ['12/01/2027', '11/02/2027', '13/03/2027'])
  assert.equal(rows[2].note, 'Rata 3 di 3')
  assert.equal(planProblem(d, 737.5), null)
})

test('piano: acconto in % o in euro, residuo rateizzato', () => {
  const pct = planDraft({ scheme: 'acconto', total: 1000, startDate: start, depositValue: 30, parts: 2 })
  assert.deepEqual(pct.map(r => [r.type, r.amount]), [['acconto', 300], ['intermedio', 350], ['saldo', 350]])
  const eur = planDraft({ scheme: 'acconto', total: 1000, startDate: start, depositMode: 'eur', depositValue: 400, parts: 3 })
  assert.deepEqual(eur.map(r => r.amount), [400, 200, 200, 200])
  assert.equal(eur[0].dueMode, 'ordine')
})

test('piano: segnala importi che non tornano col totale e date mancanti', () => {
  const d = planDraft({ scheme: 'rate', total: 900, startDate: start, parts: 3 })
  assert.match(planProblem([{ ...d[0], amount: 500 }, d[1], d[2]], 900), /superano il totale di € 200,00/)
  assert.match(planProblem([{ ...d[0], amount: 100 }, d[1], d[2]], 900), /Mancano € 200,00/)
  assert.match(planProblem([d[0], { ...d[1], date: null }, d[2]], 900), /data/)
})

test('piano: residuo di Eco Village (1950) in tre rate da 650', () => {
  const d = planDraft({ scheme: 'rate', total: 3900 - 1950, startDate: start, parts: 3 })
  assert.deepEqual(d.map(r => r.amount), [650, 650, 650])
  assert.equal(planProblem(d, 1950), null)
})
