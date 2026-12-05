// "Attivo sul cliente": cosa esiste per un cliente nelle altre app DOUBLEU
// (Production Sheet, Kit Builder), letto da api/client-workspace.js e
// diviso qui in "in corso" e "storico". Funzioni pure, senza rete: la
// lettura e' in workspaceApi.js.

export const APP_URLS = {
  production: 'https://doubleu-production-sheet.vercel.app',
  kit: 'https://doubleu-kit.vercel.app',
  design: 'https://doubleu-design-sheet.vercel.app',
}

// Ordini dell'Order App chiusi: le loro schede vanno nello storico.
const CLOSED_ORDER = ['CONSEGNATO', 'ANNULLATO']
// Un'analisi d'ordine del Kit Builder e' una fotografia: resta in evidenza
// solo finche' e' recente.
export const ANALYSIS_ACTIVE_DAYS = 45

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
      url: APP_URLS.kit,
      active: k.status !== 'consegnato',
    }
  })
}

export function analysisItems(analyses = [], now = Date.now()) {
  const limit = ANALYSIS_ACTIVE_DAYS * 86400000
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

// Tutto insieme, piu' recente prima, diviso in in corso / storico.
export function buildWorkspace(raw, orders = [], now = Date.now()) {
  const items = [
    ...productionGroups(raw?.production, orders),
    ...kitItems(raw?.kits),
    ...analysisItems(raw?.analyses, now),
  ].sort((a, b) => time(b.date) - time(a.date))
  return { active: items.filter(i => i.active), history: items.filter(i => !i.active) }
}
