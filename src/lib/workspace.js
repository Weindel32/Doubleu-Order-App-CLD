// "Attivo sul cliente": cosa esiste per un cliente nelle altre app DOUBLEU
// (Production Sheet, Kit Builder da api/client-workspace.js; Design Sheet
// dalla tabella design_sheets, che la Design Sheet tiene aggiornata) e
// diviso qui in "in corso" e "storico". Funzioni pure, senza rete: la
// lettura e' in workspaceApi.js.

export const APP_URLS = {
  production: 'https://doubleu-production-sheet.vercel.app',
  kit: 'https://doubleu-kit.vercel.app',
  design: 'https://doubleu-design-sheet.vercel.app',
}

// Ordini dell'Order App chiusi: le loro schede vanno nello storico.
const CLOSED_ORDER = ['CONSEGNATO', 'ANNULLATO']
// Un'analisi d'ordine del Kit Builder e' una fotografia, e un design gia'
// approvato e' fatto: restano in evidenza solo finche' sono recenti.
export const RECENT_DAYS = 45

const time = (d) => { const t = Date.parse(d || ''); return Number.isFinite(t) ? t : 0 }
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// Schede di produzione raggruppate per ordine: in corso finche' l'ordine
// non e' consegnato o annullato (o perso). Le schede senza ordine sono in
// corso se almeno una e' ancora in bozza.
export function productionGroups(schede = [], orders = []) {
  const byOrder = new Map()
  for (const sc of schede) {
    const key = sc.order || ''
    if (!byOrder.has(key)) byOrder.set(key, [])
    byOrder.get(key).push(sc)
  }
  const orderOf = new Map(orders.map(o => [o.id, o]))
  return [...byOrder.entries()].map(([code, list]) => {
    list.sort((a, b) => time(b.updatedAt) - time(a.updatedAt))
    const exec = list.filter(sc => sc.status === 'esecutiva').length
    const order = code ? orderOf.get(code) : null
    const active = code
      ? !(order && (CLOSED_ORDER.includes(order.status) || order.lost))
      : list.some(sc => sc.status !== 'esecutiva')
    const parts = [plural(list.length, 'scheda', 'schede')]
    if (exec) parts.push(plural(exec, 'esecutiva', 'esecutive'))
    if (list.length - exec) parts.push(plural(list.length - exec, 'bozza', 'bozze'))
    return {
      key: 'ps:' + (code || '-'),
      app: 'production',
      title: code ? `Ordine ${code}` : 'Schede senza ordine',
      status: order ? order.status : null,
      detail: parts.join(' · '),
      date: list[0]?.updatedAt || null,
      url: code ? `${APP_URLS.production}/schede?q=${encodeURIComponent(code)}` : null,
      active,
      children: list.map(sc => ({
        key: 'sc:' + sc.id,
        title: sc.article || sc.code || 'Scheda',
        detail: [sc.code, sc.type === 'costo' ? 'scheda costo' : null].filter(Boolean).join(' · '),
        status: sc.status === 'esecutiva' ? 'Esecutiva' : 'Bozza',
        url: `${APP_URLS.production}/schede/${encodeURIComponent(sc.id)}`,
      })),
    }
  })
}

const KIT_STATUS = { preventivo: 'Preventivo', ordine: 'Ordine', consegnato: 'Consegnato' }

// Progetti kit: in corso finche' non sono consegnati.
export function kitItems(kits = []) {
  return kits.map(k => {
    const qty = Number(k.qty) > 0 ? `${Number(k.qty)} pz stimati` : null
    return {
      key: 'kit:' + k.id,
      app: 'kit',
      title: k.projectName || k.name || 'Progetto kit',
      status: KIT_STATUS[k.status] || 'Bozza',
      detail: qty,
      date: k.createdAt || null,
      url: `${APP_URLS.kit}/?kit=${encodeURIComponent(k.id)}`,
      active: k.status !== 'consegnato',
    }
  })
}

export function analysisItems(analyses = [], now = Date.now()) {
  const limit = RECENT_DAYS * 86400000
  return analyses.map(a => ({
    key: 'an:' + a.id,
    app: 'kit',
    title: a.name || 'Analisi ordine',
    status: 'Analisi ordine',
    detail: null,
    date: a.updatedAt || null,
    url: APP_URLS.kit,
    active: now - time(a.updatedAt) <= limit,
  }))
}

// Schede della Design Sheet: in corso finche' sono da approvare, o se
// approvate di recente.
export function designItems(sheets = [], now = Date.now()) {
  const limit = RECENT_DAYS * 86400000
  return sheets.map(d => {
    const parts = []
    if (d.revision) parts.push(`rev. ${d.revision}`)
    if (d.articles) parts.push(plural(d.articles, 'articolo', 'articoli'))
    if (d.pdf_count) parts.push(plural(d.pdf_count, 'PDF', 'PDF'))
    return {
      key: 'ds:' + d.id,
      app: 'design',
      title: d.title || 'Scheda design',
      status: d.status === 'APPROVATO' ? 'Approvato' : 'Da approvare',
      detail: parts.join(' · ') || null,
      date: d.updated_at || null,
      url: `${APP_URLS.design}/?progetto=${encodeURIComponent(d.id)}`,
      active: d.status !== 'APPROVATO' || now - time(d.updated_at) <= limit,
    }
  })
}

// Tutto insieme, piu' recente prima, diviso in in corso / storico.
export function buildWorkspace(raw, orders = [], now = Date.now()) {
  const items = [
    ...productionGroups(raw?.production, orders),
    ...kitItems(raw?.kits),
    ...analysisItems(raw?.analyses, now),
    ...designItems(raw?.design, now),
  ].sort((a, b) => time(b.date) - time(a.date))
  return { active: items.filter(i => i.active), history: items.filter(i => !i.active) }
}
