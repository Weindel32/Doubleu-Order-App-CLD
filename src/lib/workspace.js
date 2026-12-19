// "Attivo sul cliente": cosa esiste per un cliente nelle altre app DOUBLEU
// (Production Sheet, Kit Builder da api/client-workspace.js; Design Sheet
// dalla tabella design_sheets, che la Design Sheet tiene aggiornata),
// riassunto in una riga per app: cosa c'e' in corso, a quale ordine e'
// collegato, quanto e' gia' chiuso. Funzioni pure, senza rete: la lettura
// e' in workspaceApi.js.

export const APP_URLS = {
  production: 'https://doubleu-production-sheet.vercel.app',
  kit: 'https://doubleu-kit.vercel.app',
  design: 'https://doubleu-design-sheet.vercel.app',
}

// Ordini dell'Order App chiusi: le loro schede non sono piu' in corso.
const CLOSED_ORDER = ['SPEDITO', 'CONSEGNATO', 'ANNULLATO']
// Un'analisi d'ordine del Kit Builder e' una fotografia, e un design gia'
// approvato e' fatto: contano come in corso solo finche' sono recenti.
export const RECENT_DAYS = 45

const time = (d) => { const t = Date.parse(d || ''); return Number.isFinite(t) ? t : 0 }
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const uniq = (list) => [...new Set(list.filter(Boolean))]
const latest = (dates) => dates.reduce((max, d) => (time(d) > time(max) ? d : max), null)
const ordersLabel = (codes) => (codes.length === 1 ? `ordine ${codes[0]}` : `ordini ${codes.join(', ')}`)

// Production Sheet: gli ordini a cui sono collegate schede. Un ordine e' in
// corso finche' non e' consegnato, annullato o perso; le schede senza ordine
// finche' ce n'e' una in bozza.
export function productionRow(schede = [], orders = []) {
  if (!schede.length) return null
  const orderOf = new Map(orders.map(o => [o.id, o]))
  const isOpen = (code) => { const o = orderOf.get(code); return !(o && (CLOSED_ORDER.includes(o.status) || o.lost)) }
  const codes = uniq(schede.map(sc => sc.order))
  const open = codes.filter(isOpen)
  const closed = codes.length - open.length
  const loose = schede.filter(sc => !sc.order)
  const looseOpen = loose.some(sc => sc.status !== 'esecutiva')

  const detail = []
  if (looseOpen) detail.push('schede senza ordine in bozza')
  if (closed) detail.push(plural(closed, 'ordine chiuso', 'ordini chiusi'))
  return {
    app: 'production',
    title: open.length ? `Ordin${open.length === 1 ? 'e' : 'i'} ${open.join(', ')}` : looseOpen ? 'Schede in bozza' : 'Niente in corso',
    status: open.length === 1 ? orderOf.get(open[0])?.status || null : null,
    detail: detail.join(' · ') || null,
    date: latest(schede.map(sc => sc.updatedAt)),
    url: open.length === 1 ? `${APP_URLS.production}/schede?q=${encodeURIComponent(open[0])}` : APP_URLS.production,
    active: open.length > 0 || looseOpen,
  }
}

const KIT_STATUS = { preventivo: 'Preventivo', ordine: 'Ordine', consegnato: 'Consegnato' }

// Kit Builder: i kit non consegnati, con l'ordine dell'Order App a cui sono
// collegati, e le analisi d'ordine recenti.
export function kitRow(kits = [], analyses = [], now = Date.now()) {
  if (!kits.length && !analyses.length) return null
  const open = kits.filter(k => k.status !== 'consegnato')
  const done = kits.length - open.length
  const codes = uniq(open.map(k => k.order))
  const noOrder = open.filter(k => !k.order).length
  const recent = analyses.filter(a => now - time(a.updatedAt) <= RECENT_DAYS * 86400000).length
  const states = uniq(open.map(k => KIT_STATUS[k.status] || 'Bozza'))

  const title = open.length
    ? [plural(open.length, 'kit', 'kit'), codes.length ? ordersLabel(codes) : null].filter(Boolean).join(' · ')
    : recent ? plural(recent, 'analisi ordine', 'analisi ordine') : 'Niente in corso'
  const detail = []
  if (codes.length && noOrder) detail.push(`${noOrder} senza ordine`)
  if (open.length && recent) detail.push(plural(recent, 'analisi ordine', 'analisi ordine'))
  if (done) detail.push(plural(done, 'consegnato', 'consegnati'))
  return {
    app: 'kit',
    title,
    status: states.length === 1 ? states[0] : null,
    detail: detail.join(' · ') || null,
    date: latest([...kits.map(k => k.createdAt), ...analyses.map(a => a.updatedAt)]),
    url: open.length === 1 ? `${APP_URLS.kit}/?kit=${encodeURIComponent(open[0].id)}` : APP_URLS.kit,
    active: open.length > 0 || recent > 0,
  }
}

// Design Sheet: schede da approvare, o approvate di recente.
export function designRow(sheets = [], now = Date.now()) {
  if (!sheets.length) return null
  const isOpen = (d) => d.status !== 'APPROVATO' || now - time(d.updated_at) <= RECENT_DAYS * 86400000
  const open = sheets.filter(isOpen)
  const toApprove = open.filter(d => d.status !== 'APPROVATO').length
  const older = sheets.length - open.length

  const detail = []
  if (open.length && toApprove && toApprove < open.length) detail.push(`${toApprove} da approvare`)
  if (older) detail.push(plural(older, 'approvata in passato', 'approvate in passato'))
  return {
    app: 'design',
    title: open.length === 1 ? open[0].title || 'Scheda design' : open.length ? plural(open.length, 'scheda', 'schede') : 'Niente in corso',
    status: open.length && toApprove === open.length ? 'Da approvare' : open.length && !toApprove ? 'Approvat' + (open.length === 1 ? 'a' : 'e') : null,
    detail: detail.join(' · ') || null,
    date: latest(sheets.map(d => d.updated_at)),
    url: open.length === 1 ? `${APP_URLS.design}/?progetto=${encodeURIComponent(open[0].id)}` : APP_URLS.design,
    active: open.length > 0,
  }
}

// Una riga per app che ha qualcosa per questo cliente, sempre nello stesso
// ordine: prima quelle con qualcosa in corso.
export function buildWorkspace(raw, orders = [], now = Date.now()) {
  const rows = [
    productionRow(raw?.production, orders),
    kitRow(raw?.kits, raw?.analyses, now),
    designRow(raw?.design, now),
  ].filter(Boolean)
  return [...rows.filter(r => r.active), ...rows.filter(r => !r.active)]
}
