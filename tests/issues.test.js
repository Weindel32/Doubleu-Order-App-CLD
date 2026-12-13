import { test } from 'node:test'
import assert from 'node:assert/strict'
import { relevantIssues, blockingIssues, hasOpenWarning, normSp, clientModels, defaultSeverity, orderArticles } from '../src/utils/issues.js'

const tshirtDonna = { sp: 'LS305', category: 'T-Shirt Bsc', description: 'T-Shirt Slam Donna' }
const short       = { sp: 'DUSP 08', category: 'Short', description: 'Pantaloncino' }
const vest = {
  id: 'v', tag: 'vestibilita', severity: 1, resolved: true, occurred_on: '2026-10-01',
  sp: 'LS 305', model_label: 'T-Shirt Slam Donna',
  note: 'Vestono piccole', solution: 'Una taglia in più rispetto alla richiesta',
}

test('Stelle del Sud: la vestibilità risolta delle T-shirt donna ricompare al riordino di quelle maglie', () => {
  const r = relevantIssues([vest], [tshirtDonna])
  assert.equal(r.length, 1)
  assert.equal(r[0].issue.solution, 'Una taglia in più rispetto alla richiesta')
  assert.deepEqual(r[0].articles, [tshirtDonna])
})

test('un ordine di soli pantaloncini non riceve lo stesso avviso', () => {
  assert.equal(relevantIssues([vest], [short]).length, 0)
})

test('il codice si confronta senza spazi né maiuscole', () => {
  assert.equal(normSp('dusp 05'), normSp('DUSP05'))
  assert.equal(relevantIssues([{ ...vest, sp: 'dusp08' }], [short]).length, 1)
})

test('per categoria: vale per tutti gli articoli della categoria, anche senza codice', () => {
  const cat = { ...vest, sp: '', category: 'T-Shirt Ws' }
  assert.equal(relevantIssues([cat], [{ sp: '', category: 'T-Shirt Ws', description: 'T-Shirt Donna' }]).length, 1)
  assert.equal(relevantIssues([cat], [tshirtDonna]).length, 0)
})

test('prodotto senza modello né categoria: vale per tutto il club finché è aperta', () => {
  const club = { tag: 'personalizzazione', severity: 2, resolved: false }
  assert.equal(relevantIssues([club], [short]).length, 1)
  assert.equal(relevantIssues([{ ...club, resolved: true }], [short]).length, 0)
})

test('relazione: compare solo aperta e di gravità media o alta', () => {
  const pay = { tag: 'pagamenti_lenti', severity: 2, resolved: false }
  assert.equal(relevantIssues([pay], []).length, 1)
  assert.equal(relevantIssues([{ ...pay, severity: 1 }], []).length, 0)
  assert.equal(relevantIssues([{ ...pay, resolved: true }], []).length, 0)
})

test('ordine: prima le aperte, poi per gravità', () => {
  const a = { id: 'a', tag: 'qualita', severity: 2, resolved: false, sp: 'LS305' }
  const b = { id: 'b', tag: 'pagamenti_lenti', severity: 3, resolved: false }
  const r = relevantIssues([vest, a, b], [tshirtDonna])
  assert.deepEqual(r.map(x => x.issue.id ?? x.issue.tag), ['b', 'a', 'v'])
})

test('verifica esplicita solo per le gravi aperte che riguardano l\'ordine', () => {
  const grave = { tag: 'qualita', severity: 3, resolved: false, sp: 'LS305' }
  assert.equal(blockingIssues(relevantIssues([grave], [tshirtDonna])).length, 1)
  assert.equal(blockingIssues(relevantIssues([grave], [short])).length, 0)
  assert.equal(blockingIssues(relevantIssues([{ ...grave, resolved: true }], [tshirtDonna])).length, 0)
})

test('pallino in lista: aperta e almeno media', () => {
  assert.equal(hasOpenWarning([vest]), false)
  assert.equal(hasOpenWarning([{ tag: 'vestibilita', severity: 1, resolved: false }]), false)
  assert.equal(hasOpenWarning([{ tag: 'tempi_stretti', severity: 2, resolved: false }]), true)
})

test('gravità proposta: bassa per la vestibilità, media per il resto', () => {
  assert.equal(defaultSeverity('vestibilita'), 1)
  assert.equal(defaultSeverity('qualita'), 2)
})

test('modelli del club: uno per codice, anche se scritto in modi diversi', () => {
  const orders = [
    { kits: [{ articles: [{ sp: 'DUSP 05', category: 'Sweatpants', description: 'Pantalone felpa' }, { sp: '', description: '' }] }] },
    { kits: [{ articles: [{ sp: 'DUSP05', category: 'Sweatpants', description: 'pantalone' }, { sp: '', category: 'Short', description: 'Pantaloncino' }] }] },
  ]
  const m = clientModels(orders)
  assert.equal(m.length, 2)
  assert.equal(orderArticles(orders[0].kits).length, 1)
})
