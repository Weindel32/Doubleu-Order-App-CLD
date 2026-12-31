import { newPdf, pdfName, C } from '../lib/pdfKit.js'
import { formatEuro } from './helpers.js'

// Report annuale di Analytics: due pagine, dai numeri di lib/annualReport.js.
export const annualPdfName = (r) => pdfName('DOUBLEU', 'Report', r.year)

const e0 = (n) => formatEuro(n, 0)
// Punto delle migliaia a mano: toLocaleString('it-IT') non lo mette sotto 10.000
const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const pct = (n, tot) => tot > 0 ? `${Math.round(n / tot * 100)}%` : '—'
const pct1 = (n) => `${n.toFixed(1).replace('.', ',')}%`
const signed = (n) => n === null ? '—' : n > 0 ? `+${n} gg` : `${n} gg`
const MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
const PREV = '#c9d1de'

function marginNote(g) {
  if (!g?.total) return ''
  let t = ' Il margine conta solo gli ordini con spese registrate nel Production Sheet, senza spese generali.'
  if (g.total.open) t += ' Nei consuntivi aperti ogni fase non completa vale il più alto tra speso e previsto.'
  if (g.total.development) t += ` Restano fuori ${e0(g.total.development)} di sviluppo taglie.`
  for (const c of g.toCheck) t += ` Da verificare ${c.id}: ${c.phases.join(' e ')} senza spese (${e0(c.planned)} previsti), il margine può essere più basso.`
  return t
}

export async function buildAnnualPdf(r, today = new Date()) {
  const k = await newPdf(annualPdfName(r).replace(/\.pdf$/, ''))
  const { doc, M, R } = k
  const width = R - M

  const title = (txt, right) => {
    k.sans('bold').size(8).color(C.NAVY).spaced(txt, M, k.y, {}, 1.1)
    if (right) k.sans().size(7.5).color(C.MUTED).text(right, R, k.y, { align: 'right' })
    k.rule(k.y + 3, C.NAVY, 0.4); k.y += 10
  }
  // Riga di numeri affiancati: [etichetta, valore, dettaglio]
  const stats = (cells, size = 17) => {
    const w = width / cells.length
    cells.forEach(([lab, val, sub], i) => {
      const x = M + i * w
      if (i) { doc.setDrawColor(C.BORDER); doc.setLineWidth(0.2); doc.line(x - 4, k.y - 2, x - 4, k.y + 15) }
      k.label(lab, x, k.y)
      k.serif().size(size).color(C.NAVY).text(val, x, k.y + 8)
      if (sub) { k.sans().size(7).color(C.SOFT); doc.text(k.wrap(sub, w - 7), x, k.y + 13, { lineHeightFactor: 1.35 }) }
    })
    k.y += 26
  }
  const bar = (x, y, w, h, share, color = C.GOLD) => {
    doc.setFillColor(C.RULE); doc.rect(x, y, w, h, 'F')
    if (share > 0) { doc.setFillColor(color); doc.rect(x, y, Math.max(0.6, w * share), h, 'F') }
  }

  // Testo su una riga, con i puntini se non ci sta (carattere corrente)
  const fit = (txt, w) => {
    let t = String(txt || '')
    if (doc.getTextWidth(t) <= w) return t
    while (t && doc.getTextWidth(t + '…') > w) t = t.slice(0, -1)
    return t.trimEnd() + '…'
  }

  // ── Pagina 1: fatturato ──
  k.header('REPORT ANNUALE', String(r.year))
  k.y = 42
  title('FATTURATO', `Dati aggiornati al ${today.toLocaleDateString('it-IT')}`)
  stats([
    ['VALORE ORDINI', e0(r.value), r.growth !== null ? `${r.growth > 0 ? '+' : ''}${r.growth}% sul ${r.prevYear} (${e0(r.prevValue)})` : 'IVA e spedizione comprese'],
    ['NETTO IVA', e0(r.net), 'imponibile e spedizione'],
    [`INCASSATO NEL ${r.year}`, e0(r.collected), 'anche su ordini di altri anni'],
    ['DA INCASSARE', e0(r.pending + r.residual), `${e0(r.pending)} in rate, ${e0(r.residual)} da pianificare`],
  ])
  stats([
    ['ORDINI', String(r.orders), r.cancelled ? `${r.cancelled} annullat${r.cancelled === 1 ? 'o' : 'i'}, non contat${r.cancelled === 1 ? 'o' : 'i'}` : 'confermati'],
    ['CLUB', String(r.clubs.length), 'con almeno un ordine'],
    ['VALORE MEDIO', e0(r.average), 'per ordine'],
    ['PEZZI', num(r.pieces), r.gifts ? `più ${r.gifts} in omaggio` : 'prodotti o in lavorazione'],
  ])

  const g = r.margin
  if (g) {
    const t = g.total
    title('MARGINE LORDO', 'Dai consuntivi del Production Sheet')
    if (t) {
      stats([
        [t.open ? 'PROVVISORIO' : 'DEFINITIVO', e0(t.profit), `su ${e0(t.revenue)} di merce, IVA esclusa`],
        ['IN PERCENTUALE', pct1(t.pct), 'del ricavo di quegli ordini'],
        ['COPERTURA', `${g.coverage}%`, `del netto: ${t.orders} ordin${t.orders === 1 ? 'e' : 'i'} su ${t.total}`],
        ['CONSUNTIVI', `${t.orders - t.open} chius${t.orders - t.open === 1 ? 'o' : 'i'}`, `${t.open} apert${t.open === 1 ? 'o' : 'i'}`],
      ])
    } else { k.sans().size(8.5).color(C.SOFT).text('Nessun ordine di questo anno ha spese registrate.', M, k.y); k.y += 12 }
  }

  title('ANDAMENTO MENSILE', 'Valore ordini per data dell\'ordine')
  const max = Math.max(...r.months, ...(r.prevMonths || []), 1)
  const H = 44, axis = 18, slot = (width - axis) / 12, base = k.y + H
  for (const t of [0, 0.5, 1]) {
    k.rule(base - H * t, C.RULE, 0.2, M + axis)
    k.sans().size(6.2).color(C.MUTED).text(e0(max * t), M + axis - 3, base - H * t + 0.8, { align: 'right' })
  }
  const bw = r.prevMonths ? 4.2 : 7
  const column = (x, v, color) => { if (v > 0) { const h = Math.max(0.6, v / max * H); doc.setFillColor(color); doc.rect(x, base - h, bw, h, 'F') } }
  MONTHS.forEach((m, i) => {
    const mid = M + axis + slot * (i + 0.5)
    if (r.prevMonths) { column(mid - bw - 0.3, r.prevMonths[i], PREV); column(mid + 0.3, r.months[i], C.GOLD) }
    else column(mid - bw / 2, r.months[i], C.GOLD)
    k.sans().size(6.8).color(C.SOFT).text(m, mid, base + 4.5, { align: 'center' })
  })
  k.y = base + 10
  let lx = M + axis
  for (const [lab, col] of [r.prevMonths && [r.prevYear, PREV], [r.year, C.GOLD]].filter(Boolean)) {
    doc.setFillColor(col); doc.rect(lx, k.y - 2.2, 2.6, 2.6, 'F')
    k.sans().size(7).color(C.SOFT).text(String(lab), lx + 4, k.y); lx += 18
  }
  k.y += 13

  const top = r.clubs.slice(0, 6)
  title('PRIMI CLUB', r.clubs.length > top.length ? `${top.length} di ${r.clubs.length}` : '')
  // Con il margine le colonne si stringono e se ne aggiunge una a destra
  const col = g?.total ? { name: 60, orders: 63, bar: 80, barW: 22, pct: 113, value: 135 } : { name: 78, orders: 82, bar: 102, barW: 32, pct: 146, value: width }
  if (g?.total) {
    k.y -= 3
    k.sans().size(6.2).color(C.MUTED).text('VALORE', M + col.value, k.y, { align: 'right' })
    k.text('MARGINE', R, k.y, { align: 'right' }); k.y += 6
  }
  for (const c of top) {
    k.sans('bold').size(9).color(C.NAVY).text(fit(c.name, col.name), M, k.y)
    k.sans().size(7.5).color(C.SOFT).text(`${c.orders} ordin${c.orders === 1 ? 'e' : 'i'}`, M + col.orders, k.y)
    bar(M + col.bar, k.y - 2.4, col.barW, 2.4, r.value > 0 ? c.total / r.value : 0)
    k.sans().size(7.5).color(C.SOFT).text(pct(c.total, r.value), M + col.pct, k.y, { align: 'right' })
    k.sans('bold').size(9).color(C.NAVY).text(e0(c.total), M + col.value, k.y, { align: 'right' })
    if (g?.total) {
      const m = g.byClub[c.name]
      k.sans(m ? 'bold' : 'normal').size(9).color(m ? C.NAVY : C.MUTED).text(m ? `${e0(m.profit)} · ${Math.round(m.pct)}%` : '—', R, k.y, { align: 'right' })
      if (m && m.orders < m.total) k.sans().size(6.2).color(C.MUTED).text(`su ${m.orders} ordin${m.orders === 1 ? 'e' : 'i'} di ${m.total}`, R, k.y + 3, { align: 'right' })
    }
    k.y += 8
  }

  // ── Pagina 2: operatività ──
  doc.addPage(); k.y = 22
  title('TIPO DI ORDINE')
  stats([
    ['ISTITUZIONALE', e0(r.institutional), `${pct(r.institutional, r.value)} del valore ordini`],
    ['SOCI / SHOP', e0(r.soci), `${pct(r.soci, r.value)} del valore ordini`],
  ])

  const d = r.delivery
  title('CONSEGNE', d ? `${d.total} ordin${d.total === 1 ? 'e consegnato' : 'i consegnati'} nel ${r.year}` : '')
  if (d) {
    stats([
      ['SCARTO MEDIO', signed(d.avg), 'sulla data prevista'],
      ['SENZA CLIENTE', signed(d.own.avg), d.own.excluded ? `esclus${d.own.excluded === 1 ? 'o 1 ritardo' : `i ${d.own.excluded} ritardi`} del cliente` : 'nessun ritardo segnato come causa cliente'],
      ['PUNTUALI', String(d.onTime), 'in data o in anticipo'],
      ['1–10 GG', String(d.mild), `di ritardo, ${pct(d.mild, d.total)}`],
      ['OLTRE 10 GG', String(d.severe), `di ritardo, ${pct(d.severe, d.total)}`],
    ])
  } else { k.sans().size(8.5).color(C.SOFT).text('Nessuna consegna con data prevista e reale in questo anno.', M, k.y); k.y += 14 }

  const q = r.quotes
  title('PREVENTIVI', `Emessi nel ${r.year}`)
  stats([
    ['CONVERSIONE', q.rate === null ? '—' : `${q.rate}%`, 'su convertiti e persi'],
    ['CONVERTITI', String(q.converted), 'diventati ordine'],
    ['PERSI', String(q.lost), ''],
    ['APERTI', String(q.open), 'in attesa di esito'],
  ])

  title('PEZZI PER CATEGORIA', `${num(r.pieces)} pezzi`)
  const maxCat = r.categories[0]?.[1] || 1
  const shown = r.categories.length > 11 ? [...r.categories.slice(0, 10), ['Altre categorie', r.categories.slice(10).reduce((s, c) => s + c[1], 0)]] : r.categories
  for (const [cat, n] of shown) {
    k.sans().size(8.5).color(C.NAVY).text(cat, M, k.y)
    bar(M + 42, k.y - 2.4, 100, 2.4, Math.min(1, n / maxCat))
    k.sans('bold').size(8.5).color(C.NAVY).text(num(n), M + 160, k.y, { align: 'right' })
    k.sans().size(7.5).color(C.SOFT).text(pct(n, r.pieces), R, k.y, { align: 'right' })
    k.y += 7
  }

  k.y += 4
  const note = k.sans().size(7).wrap(`Come si leggono i numeri. Gli ordini contano nell'anno della loro data; valore ordini comprende IVA e spedizione. L'incassato conta i pagamenti arrivati nel ${r.year}, anche se riferiti a ordini precedenti. Da incassare è quanto manca oggi sugli ordini del ${r.year}. Preventivi e ordini annullati sono esclusi da fatturato e pezzi.${marginNote(g)}`, width)
  k.ensure(note.length * 3.6); k.color(C.SOFT); doc.text(note, M, k.y, { lineHeightFactor: 1.45 })

  k.footer(`DOUBLEU · REPORT ${r.year}`, 'Uso interno')
  return k.blob()
}
