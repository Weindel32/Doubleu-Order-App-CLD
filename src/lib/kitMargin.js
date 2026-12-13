// Margine degli ordini calcolato in Kit Builder. Al salvataggio di un kit,
// Kit Builder scrive in projects.data.risultato ricavo netto, utile e
// margine (e il consuntivo quando il kit e' un ordine): qui non si ricalcola
// niente, si sommano i kit collegati allo stesso ordine (data.oaQuote.id).
// Funzioni pure: la lettura e' in api/kit-margins.js.

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const time = (d) => { const t = Date.parse(d || ''); return Number.isFinite(t) ? t : 0 }

// Un risultato e' utilizzabile se ha ricavo e utile numerici.
const valid = (r) => r && num(r.ricavoNetto) !== null && num(r.utile) !== null

// rows: [{ order, risultato }] (un elemento per kit di Kit Builder).
// Ritorna { [codiceOrdine]: { margin, profit, revenue, cons, kits, withResult, updatedAt } }
// - margin: utile totale / ricavo netto totale dei kit con risultato;
// - cons: lo stesso sul consuntivo, solo se tutti quei kit ce l'hanno;
// - kits / withResult: kit collegati e quanti hanno il risultato
//   (se sono meno, il margine e' parziale).
export function aggregateKitMargins(rows = []) {
  const byOrder = {}
  for (const row of rows) {
    const code = String(row?.order || '').trim()
    if (!code) continue
    const g = byOrder[code] || (byOrder[code] = { kits: 0, done: [] })
    g.kits++
    if (valid(row.risultato)) g.done.push(row.risultato)
  }
  const out = {}
  for (const [code, g] of Object.entries(byOrder)) {
    const revenue = g.done.reduce((s, r) => s + r.ricavoNetto, 0)
    const profit = g.done.reduce((s, r) => s + r.utile, 0)
    const consAll = g.done.length > 0 && g.done.every(r => r.consuntivo && num(r.consuntivo.utile) !== null)
    const consProfit = consAll ? g.done.reduce((s, r) => s + r.consuntivo.utile, 0) : null
    const updated = g.done.map(r => r.calcolatoIl).filter(Boolean).sort((a, b) => time(b) - time(a))[0] || null
    out[code] = {
      kits: g.kits,
      withResult: g.done.length,
      revenue: g.done.length ? revenue : null,
      profit: g.done.length ? profit : null,
      margin: g.done.length && revenue > 0 ? profit / revenue : null,
      cons: consAll && revenue > 0 ? consProfit / revenue : null,
      updatedAt: updated,
    }
  }
  return out
}

export const pct = (m) => (m === null || m === undefined ? '—' : `${(m * 100).toFixed(1).replace('.', ',')}%`)

const shortDate = (d) => {
  const t = time(d)
  return t ? new Date(t).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : null
}

// Testo breve per una riga di storico: "Margine 47,9% · consuntivo 46,0%".
// null se l'ordine non ha kit con risultato.
export function marginLine(m) {
  if (!m || m.margin === null) return null
  const parts = [`Margine ${pct(m.margin)}`]
  if (m.cons !== null) parts.push(`consuntivo ${pct(m.cons)}`)
  if (m.withResult < m.kits) parts.push(`parziale, ${m.withResult} kit su ${m.kits}`)
  return parts.join(' · ')
}

// Nota sotto il margine: da dove viene e quanto e' aggiornato.
export function marginNote(m) {
  if (!m) return null
  if (m.margin === null) {
    return m.kits === 1
      ? 'Il kit collegato non ha ancora il margine: compare dopo il prossimo salvataggio in Kit Builder.'
      : `I ${m.kits} kit collegati non hanno ancora il margine: compare dopo il prossimo salvataggio in Kit Builder.`
  }
  const parts = ['Da Kit Builder']
  const d = shortDate(m.updatedAt)
  if (d) parts.push(`aggiornato il ${d}`)
  if (m.withResult < m.kits) parts.push(`${m.kits - m.withResult} kit ancora da risalvare`)
  return parts.join(' · ')
}
