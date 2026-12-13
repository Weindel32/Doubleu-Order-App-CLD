// Criticità cliente: aree, gravità e regola che decide quali mostrare
// nell'editor di un ordine o preventivo.
//
// Prodotto (vestibilità, materiali, qualità, personalizzazione): può
// riguardare un modello (codice SP) o una categoria. Compare solo se quel
// modello o quella categoria è nell'ordine, anche da risolta, perché la
// soluzione adottata va ripetuta al riordino. Senza modello né categoria
// riguarda tutto il club.
// Relazione (pagamenti, modifiche, tempi…): riguarda il club e compare
// finché è aperta, solo se di gravità media o alta.

export const ISSUE_TAGS = [
  { value: 'vestibilita',            label: 'Vestibilità / taglie',          group: 'prodotto',  severity: 1 },
  { value: 'materiali',              label: 'Materiali / tessuto',           group: 'prodotto',  severity: 2 },
  { value: 'qualita',                label: 'Qualità / difetti',             group: 'prodotto',  severity: 2 },
  { value: 'personalizzazione',      label: 'Stampe / ricami / grafica',     group: 'prodotto',  severity: 2 },
  { value: 'pagamenti_lenti',        label: 'Pagamenti lenti',               group: 'relazione', severity: 2 },
  { value: 'modifiche_continue',     label: 'Modifiche continue',            group: 'relazione', severity: 2 },
  { value: 'taglie_in_ritardo',      label: 'Taglie consegnate in ritardo',  group: 'relazione', severity: 2 },
  { value: 'tempi_stretti',          label: 'Tempi stretti',                 group: 'relazione', severity: 2 },
  { value: 'referente_instabile',    label: 'Referente instabile',           group: 'relazione', severity: 2 },
  { value: 'interlocutori_multipli', label: 'Più interlocutori decidono',    group: 'relazione', severity: 2 },
  { value: 'pressione_prezzo',       label: 'Pressione sul prezzo',          group: 'relazione', severity: 2 },
  { value: 'consegna',               label: 'Consegna / spedizione',         group: 'relazione', severity: 2 },
  { value: 'altro',                  label: 'Altro',                         group: 'relazione', severity: 2 },
]

const BY_TAG = Object.fromEntries(ISSUE_TAGS.map(t => [t.value, t]))

export const tagLabel = (tag) => BY_TAG[tag]?.label || tag || '—'
export const isProductIssue = (issue) => BY_TAG[issue?.tag]?.group === 'prodotto'
export const defaultSeverity = (tag) => BY_TAG[tag]?.severity ?? 2

export const SEVERITY_LABEL = { 1: 'Bassa', 2: 'Media', 3: 'Alta' }

// Codice modello confrontabile: 'DUSP 05', 'dusp05' e 'DUSP05' sono lo stesso.
export const normSp = (sp) => (sp || '').toUpperCase().replace(/\s+/g, '')
const normCat = (c) => (c || '').trim().toLowerCase()

// Ambito di una criticità di prodotto: modello, categoria o tutto il club.
export function issueScope(issue) {
  if (normSp(issue?.sp)) return 'modello'
  if (normCat(issue?.category)) return 'categoria'
  return 'club'
}

export function scopeLabel(issue) {
  const scope = issueScope(issue)
  if (scope === 'modello') return [issue.sp.trim(), issue.model_label].filter(Boolean).join(' · ')
  if (scope === 'categoria') return issue.category.trim()
  return 'Tutto il club'
}

export function issueMatchesArticle(issue, article) {
  const scope = issueScope(issue)
  if (scope === 'modello') return normSp(article?.sp) === normSp(issue.sp)
  if (scope === 'categoria') return normCat(article?.category) === normCat(issue.category)
  return true
}

// Articoli di un ordine (kit e articoli singoli) con almeno la descrizione o il codice.
export const orderArticles = (kits) =>
  (kits || []).flatMap(k => k.articles || []).filter(a => normSp(a.sp) || (a.description || '').trim())

// Criticità da mostrare nell'editor, con gli articoli che le hanno fatte
// emergere. Prima le aperte, poi per gravità e data.
export function relevantIssues(issues, articles) {
  const out = []
  for (const issue of issues || []) {
    if (isProductIssue(issue)) {
      const matched = issueScope(issue) === 'club'
        ? (issue.resolved ? [] : [null])
        : (articles || []).filter(a => issueMatchesArticle(issue, a))
      if (matched.length) out.push({ issue, articles: matched.filter(Boolean) })
    } else if (!issue.resolved && (issue.severity || 2) >= 2) {
      out.push({ issue, articles: [] })
    }
  }
  return out.sort((a, b) =>
    (a.issue.resolved ? 1 : 0) - (b.issue.resolved ? 1 : 0)
    || (b.issue.severity || 0) - (a.issue.severity || 0)
    || String(b.issue.occurred_on || '').localeCompare(String(a.issue.occurred_on || '')))
}

// Criticità gravi e aperte che riguardano l'ordine: chiedono una verifica
// esplicita prima della conferma.
export const blockingIssues = (relevant) =>
  (relevant || []).filter(r => !r.issue.resolved && r.issue.severity === 3)

// Pallino nella lista Clienti: almeno una criticità aperta di gravità media o alta.
export const hasOpenWarning = (issues) => (issues || []).some(i => !i.resolved && (i.severity || 2) >= 2)

// Modelli che il club ha già ordinato, per scegliere a cosa collegare una
// criticità: uno per codice (o per descrizione se il codice manca), il più recente.
export function clientModels(orders) {
  const seen = new Map()
  for (const o of orders || []) {
    for (const a of orderArticles(o.kits)) {
      const key = normSp(a.sp) || `#${(a.category || '').trim()}|${(a.description || '').trim().toLowerCase()}`
      if (!seen.has(key)) seen.set(key, { sp: (a.sp || '').trim(), category: (a.category || '').trim(), label: (a.description || '').trim() })
    }
  }
  return [...seen.values()].sort((a, b) => (a.category || '').localeCompare(b.category || '') || (a.label || '').localeCompare(b.label || ''))
}
