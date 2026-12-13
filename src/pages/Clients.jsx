import { useEffect, useMemo, useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import { MUTED, CREAM, FAINT, RAISED, LINE, LINE_SOFT, LINE_STRONG, CHIP_BORDER, ALERT_SOFT, ALERT_LINE, SURFACE, SURFACE_2, ROW_HOVER, BRASS, STEEL, ALERT, SUCCESS, OVERLAY, statusLabel, SANS, SERIF, NUMS } from '../tokens.js'
import { s, badgeStyle, btnStyle, chipStyle } from '../tokens.js'
import StatCard from '../components/StatCard.jsx'
import SampleTimeline from '../components/SampleTimeline.jsx'
import CommercialHistory from '../components/CommercialHistory.jsx'
import { useKitMargins } from '../lib/kitMarginApi.js'
import ClientWorkspace from '../components/ClientWorkspace.jsx'
import ActIcon from '../components/ActIcon.jsx'
import { OutcomeBadge } from '../components/ProspectActivities.jsx'
import { activityLabel, doneActivities, fmtDay, actDay } from '../lib/activities.js'
import { shipmentFromClient } from '../components/SampleModal.jsx'
import { paymentSummary, formatEuro } from '../utils/helpers.js'
import { euro } from '../utils/samples.js'
import { enrichClient } from '../lib/clientStats.js'
import { MIN_INCASSI_PER_GIUDIZIO } from '../utils/payments.js'
import { ClientIssuesSection } from '../components/ClientIssues.jsx'
import ClientInsights from '../components/ClientInsights.jsx'
import { fetchAllClientIssues } from '../lib/dataService.js'
import { hasOpenWarning } from '../utils/issues.js'

const DB_CATEGORIES = ['club', 'retailer', 'distributor', 'private_label', 'partnership']

// Badge tipo cliente (DESIGN §7): chip neutri, senza colore pieno. Il valore
// salvato (ANCHOR, ALLIED, SCOUT) non cambia, cambia solo l'etichetta.
const TIER_LABEL = { ANCHOR: 'Anchor', ALLIED: 'Allied', SCOUT: 'Scout' }
const neutralChip = {
  display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 10px', borderRadius: 12,
  fontSize: 12, fontWeight: 500, color: CREAM, border: `1px solid ${CHIP_BORDER}`,
  whiteSpace: 'nowrap', fontFamily: SANS, lineHeight: 1,
}
const dotChip = (dot) => ({ ...chipStyle(dot), height: 24, fontSize: 12 })

function TierBadge({ tier }) {
  return <span style={neutralChip}>{TIER_LABEL[tier] || tier}</span>
}

function CatChip({ cat }) {
  if (!cat) return null
  return <span style={{ ...neutralChip, color: MUTED }}>{cat}</span>
}

function ShopChip({ long }) {
  return <span style={dotChip(SUCCESS)}>{long ? 'Shop attivo' : 'Shop'}</span>
}

// Il profilo pagatore non si digita: e' calcolato dallo storico incassi e si
// aggiorna da se'. L'etichetta serve a scorrere, il numero di giorni accanto
// dice quanto — "+18gg su 6 incassi" fa decidere, "due stelle" no.
const payerDays = (p) => p.typical === null ? null
  : p.typical === 0 ? '0 gg'
  : p.typical < 0   ? `${p.typical} gg`
  : `+${p.typical} gg`

// Rating pagamenti: una lettera sola, su una sola domanda — rispetta le
// scadenze concordate? Le dilazioni stanno nelle abitudini, non qui.
const RATING_DOT = { A: SUCCESS, B: STEEL, C: ALERT, D: ALERT, nd: FAINT }
function RatingBadge({ rating, days }) {
  if (!rating) return null
  return (
    <span title={`${rating.title}: ${rating.reason}`} style={{ ...dotChip(RATING_DOT[rating.grade] || FAINT), color: rating.grade === 'D' ? ALERT : CREAM }}>
      {rating.grade === 'nd' ? 'n.d.' : `Rating ${rating.grade}`}
      {days && <span style={{ color: FAINT, marginLeft: 5, fontVariantNumeric: NUMS }}>· {days}</span>}
    </span>
  )
}

// Termini concordati per i preset della modalita' nelle condizioni cliente.
const TERMS_PRESETS = [
  { label: 'Saldo all\u2019ordine', apply: () => ({ payment_deposit_percent: '', payment_balance_due_mode: 'ordine', payment_balance_offset_days: 0, payment_installments: 1 }) },
  { label: 'Saldo alla consegna', apply: () => ({ payment_deposit_percent: '', payment_balance_due_mode: 'consegna', payment_balance_offset_days: 0, payment_installments: 1 }) },
  { label: 'Acconto + saldo', apply: (f) => ({ payment_deposit_percent: Number(f.payment_deposit_percent) > 0 ? f.payment_deposit_percent : 50, payment_balance_due_mode: 'consegna', payment_installments: 1 }) },
  { label: 'Rateizzato', apply: (f) => ({ payment_deposit_percent: '', payment_balance_due_mode: 'consegna', payment_installments: Number(f.payment_installments) > 1 ? f.payment_installments : 3 }) },
  { label: 'Acconto + rate', apply: (f) => ({ payment_deposit_percent: Number(f.payment_deposit_percent) > 0 ? f.payment_deposit_percent : 50, payment_balance_due_mode: 'consegna', payment_installments: Number(f.payment_installments) > 1 ? f.payment_installments : 3 }) },
]

function InfoField({ label, value }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12.5, color: FAINT, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 14, color: CREAM, overflowWrap: 'anywhere' }}>{value}</div>
    </div>
  )
}

// Sezione della scheda: titolo maiuscolo piccolo, azione a destra, filo
// sopra. Niente card annidate (DESIGN §7).
function Section({ title, count, action, hint, first, children }) {
  return (
    <section style={{ paddingTop: first ? 0 : 28, borderTop: first ? 'none' : `1px solid ${LINE}` }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 18 }}>
        <div>
          <div style={{ fontSize: 12, letterSpacing: '0.1em', color: FAINT, textTransform: 'uppercase' }}>
            {title}{count != null && <span style={{ marginLeft: 8, fontVariantNumeric: NUMS }}>{count}</span>}
          </div>
          {hint && <div style={{ fontSize: 12.5, color: FAINT, marginTop: 6 }}>{hint}</div>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Switch({ on, onClick, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div role="switch" aria-checked={!!on} tabIndex={0} onClick={onClick} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}
        style={{ width: 40, height: 22, borderRadius: 11, position: 'relative', cursor: 'pointer', background: on ? SUCCESS : RAISED, transition: 'background 0.2s', flexShrink: 0 }}>
        <div style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: CREAM, transition: 'left 0.2s' }}/>
      </div>
      <span style={{ fontSize: 13, color: on ? CREAM : MUTED }}>{label}</span>
    </div>
  )
}

const smallBtn = { ...btnStyle(false), minHeight: 32, padding: '0 14px', flexShrink: 0 }
const hint = { fontSize: 12.5, color: FAINT, marginTop: 6, lineHeight: 1.5 }
const segStyle = (active) => ({ height: 32, padding: '0 14px', borderRadius: 7, border: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 13, fontWeight: 500, background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED, whiteSpace: 'nowrap' })
const toggleStyle = (active, dot) => ({
  display: 'inline-flex', alignItems: 'center', gap: 8, height: 32, padding: '0 13px', borderRadius: 16, cursor: 'pointer',
  fontFamily: SANS, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap',
  background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED,
  border: `1px solid ${active ? LINE_STRONG : LINE}`,
})
const Dot = ({ c }) => <span style={{ width: 6, height: 6, borderRadius: '50%', background: c, flexShrink: 0 }}/>
const eur0 = (n) => formatEuro(n, 0)
const rowHover = {
  onMouseEnter: e => { e.currentTarget.style.background = ROW_HOVER },
  onMouseLeave: e => { e.currentTarget.style.background = 'transparent' },
}

const inp = { ...s.input }

// Dati della scheda che precompilano un ordine o preventivo nuovo. Tutti:
// il passo «Cliente» viene saltato, quindi un campo mancante qui finirebbe
// vuoto nell'ordine.
const clientPrefill = (c) => ({
  id: c.id, name: c.name, contact: c.contact || '', email: c.email || '', phone: c.phone || '',
  address: c.address || '', city: c.city || '', country: c.country || 'Italia',
})

export default function Clients({ orders, clients, prospects = [], setView, setEditOrder, onOpenOrder, onNewOrderFromClient, onNewQuoteFromClient, onUpdateClient, onCreateClient, onLinkOrder, shipments = [], onNewSample, selectedId, setSelectedId }) {
  const [editForm,   setEditForm]     = useState(null)
  // Criticità di tutti i clienti, per il pallino in lista.
  const [allIssues,  setAllIssues]    = useState([])
  useEffect(() => { fetchAllClientIssues().then(setAllIssues) }, [])
  const warnIds = useMemo(() => {
    const by = {}
    for (const i of allIssues) (by[i.client_id] ||= []).push(i)
    return new Set(Object.keys(by).filter(id => hasOpenWarning(by[id])))
  }, [allIssues])
  const [editSaving, setEditSaving]   = useState(false)
  const [termsForm,  setTermsForm]    = useState(null)
  const [termsSaving, setTermsSaving] = useState(false)
  const [linking,    setLinking]      = useState(false)
  const [actsOpen,   setActsOpen]     = useState(false)
  const [newForm,    setNewForm]      = useState(null)
  const [newSaving,  setNewSaving]    = useState(false)
  const [search,     setSearch]       = useState('')
  const [tierFilter, setTierFilter]   = useState('ALL')
  const [catFilter,  setCatFilter]    = useState('ALL')
  const [shopOnly,   setShopOnly]     = useState(false)
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [ratingFilter, setRatingFilter] = useState('ALL')
  const [noOrders,   setNoOrders]     = useState(false)
  const [sortKey,    setSortKey]      = useState('total')
  const [sortDir,    setSortDir]      = useState('desc')

  const enriched = clients.map(c => enrichClient(c, orders, shipments))
  // L'anagrafica nasce anche da un preventivo o da una campionatura: è
  // cliente solo chi ha almeno un ordine confermato. Gli altri restano
  // raggiungibili dal filtro "Senza ordini".
  const isCustomer    = c => c.confirmed.length > 0
  const customerCount = enriched.filter(isCustomer).length
  const noOrdersCount = enriched.length - customerCount

  const totalRevenue = enriched.reduce((s, c) => s + c.total, 0)
  const anchorCount  = enriched.filter(c => c.tier === 'ANCHOR').length
  const alliedCount  = enriched.filter(c => c.tier === 'ALLIED').length

  const q = search.trim().toLowerCase()
  const filtered = enriched.filter(c => {
    if (isCustomer(c) === noOrders) return false
    if (tierFilter !== 'ALL' && c.tier !== tierFilter) return false
    if (catFilter  !== 'ALL' && (c.category || '') !== catFilter) return false
    if (shopOnly && !c.shop_attivo) return false
    if (overdueOnly && !c.payer.hasOverdue) return false
    if (ratingFilter !== 'ALL' && c.rating.grade !== ratingFilter) return false
    if (q) {
      const hay = [c.name, c.city, c.province, c.country, c.email, c.vat_number, c.fiscal_code].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const sorted = [...filtered].sort((a, b) => {
    let cmp
    if      (sortKey === 'name')   cmp = (a.name || '').localeCompare(b.name || '', 'it')
    else if (sortKey === 'orders') cmp = a.confirmed.length - b.confirmed.length
    else if (sortKey === 'last')   cmp = a.lastTs - b.lastTs
    else                           cmp = a.total - b.total
    return sortDir === 'asc' ? cmp : -cmp
  })

  const SORT_LABELS = { total:'Fatturato', name:'Nome', last:'Ultimo ordine', orders:'N° ordini' }

  const selected       = selectedId ? enriched.find(c => c.id === selectedId) : null
  // Il prospect che ha generato questo cliente (se ancora tracciato come
  // tale) porta con sé lo storico di attività commerciali pre-vendita.
  const linkedProspect = selected ? prospects.find(p => p.client_id === selected.id) : null
  // Margine degli ordini da Kit Builder, per lo storico commerciale
  const kitMargins = useKitMargins(selected ? selected.allOrders.map(o => o.id) : [])

  const closeModal = () => { setSelectedId(null); setEditForm(null); setTermsForm(null); setActsOpen(false) }
  const linkedActs = linkedProspect ? doneActivities(linkedProspect) : []

  const openEdit = () => {
    if (!selected) return
    setEditForm({
      name:        selected.name,
      category:    selected.category   || '',
      city:        selected.city       || '',
      province:    selected.province   || '',
      country:     selected.country    || 'Italia',
      vat_number:  selected.vat_number || '',
      fiscal_code: selected.fiscal_code || '',
      email:       selected.email      || '',
      phone:       selected.phone      || '',
      address:     selected.address    || '',
      contact:     selected.contact    || '',
      shop_attivo: selected.shop_attivo || false,
    })
  }

  // Le condizioni di pagamento si modificano dalla loro card, senza passare
  // dall'anagrafica: sono la cosa che si ritocca piu' spesso.
  const openTermsEdit = () => {
    if (!selected) return
    setTermsForm({
      payment_deposit_percent:     selected.payment_deposit_percent ?? '',
      payment_deposit_min_amount:  selected.payment_deposit_min_amount ?? '',
      payment_balance_due_mode:    selected.payment_balance_due_mode || 'consegna',
      payment_balance_offset_days: selected.payment_balance_offset_days ?? 0,
      payment_installments:        selected.payment_installments || 1,
      payment_installment_every_days: selected.payment_installment_every_days || 30,
      payment_notes:               selected.payment_notes || '',
    })
  }

  const handleTermsSave = async () => {
    if (!termsForm || !selected) return
    setTermsSaving(true)
    await onUpdateClient(selected.id, {
      payment_deposit_percent:     termsForm.payment_deposit_percent === '' ? null : Number(termsForm.payment_deposit_percent),
      payment_deposit_min_amount:  termsForm.payment_deposit_min_amount === '' ? null : Number(termsForm.payment_deposit_min_amount),
      payment_balance_due_mode:    termsForm.payment_balance_due_mode || 'consegna',
      payment_balance_offset_days: parseInt(termsForm.payment_balance_offset_days) || 0,
      payment_installments:        Math.max(1, parseInt(termsForm.payment_installments) || 1),
      payment_installment_every_days: Math.max(1, parseInt(termsForm.payment_installment_every_days) || 30),
      payment_notes:               termsForm.payment_notes || null,
    })
    setTermsForm(null)
    setTermsSaving(false)
  }

  const handleSave = async () => {
    if (!editForm || !selected || !editForm.name.trim()) return
    setEditSaving(true)
    await onUpdateClient(selected.id, {
      name:        editForm.name.trim(),
      category:    editForm.category   || null,
      city:        editForm.city       || null,
      province:    editForm.province   || null,
      country:     editForm.country    || 'Italia',
      vat_number:  editForm.vat_number || null,
      fiscal_code: editForm.fiscal_code || null,
      email:       editForm.email      || null,
      phone:       editForm.phone      || null,
      address:     editForm.address    || null,
      contact:     editForm.contact    || null,
      shop_attivo: editForm.shop_attivo || false,
    })
    setEditForm(null)
    setEditSaving(false)
  }

  const handleLinkOne = async (orderId) => {
    if (!selected) return
    setLinking(true)
    await onLinkOrder(orderId, selected.id)
    setLinking(false)
  }

  const handleLinkAll = async () => {
    if (!selected) return
    setLinking(true)
    for (const o of selected.unlinkable) await onLinkOrder(o.id, selected.id)
    setLinking(false)
  }

  const handleCreateNew = async () => {
    if (!newForm?.name?.trim()) return
    setNewSaving(true)
    await onCreateClient({
      name:       newForm.name.trim(),
      category:   newForm.category   || null,
      city:       newForm.city       || null,
      province:   newForm.province   || null,
      country:    newForm.country    || 'Italia',
      vat_number: newForm.vat_number || null,
      fiscal_code: newForm.fiscal_code || null,
      email:      newForm.email      || null,
      phone:      newForm.phone      || null,
      address:    newForm.address    || null,
      contact:    newForm.contact    || null,
    })
    setNewForm(null)
    setNewSaving(false)
  }

  const emptyNew = () => setNewForm({ name:'', category:'', city:'', province:'', country:'Italia', vat_number:'', fiscal_code:'', email:'', phone:'', address:'', contact:'' })
  const th = { ...s.th, padding:'16px 12px', whiteSpace:'nowrap' }
  const td = { padding:'16px 12px', borderBottom:`1px solid ${LINE_SOFT}`, verticalAlign:'middle', fontVariantNumeric:NUMS }
  const tierCount = { ALL: null, ANCHOR: anchorCount, ALLIED: alliedCount, SCOUT: null }

  return (
    <div>
      {!selected && (
      <>
      <PageHeader label="Anagrafica e storico commerciale" title="Clienti"
        actions={<button style={btnStyle(false)} onClick={emptyNew}>+ Nuovo Cliente</button>}/>

      {/* ── Fascia KPI ── */}
      <section style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(200px, 1fr))', border:`1px solid ${LINE}`, borderRadius:14, background:SURFACE, overflow:'hidden', marginBottom:28 }}>
        <StatCard bare divider label="Clienti in archivio" value={customerCount} sub={noOrdersCount ? `+ ${noOrdersCount} senza ordini` : 'Con almeno un ordine confermato'}/>
        <StatCard bare divider label="Fatturato totale" value={eur0(totalRevenue)} sub="Ordini confermati"/>
        <StatCard bare divider label="Anchor" value={anchorCount} sub="Fatturato ≥ 4.000 €"/>
        <StatCard bare label="Allied" value={alliedCount} sub="Fatturato ≥ 1.000 €"/>
      </section>

      {clients.length === 0 ? (
        <div style={{ textAlign:'center', padding:'60px 0', color:MUTED }}>
          <div style={{ fontFamily:SERIF, fontSize:24, color:CREAM }}>Nessun cliente ancora</div>
          <div style={{ fontSize:13, marginTop:8 }}>Clicca "+ Nuovo Cliente" per aggiungerne uno</div>
        </div>
      ) : (
        <>
          {/* ── Segmento tipo + ricerca ── */}
          <div style={{ display:'flex', flexWrap:'wrap', gap:12, alignItems:'center', justifyContent:'space-between', marginBottom:14 }}>
            <div role="tablist" aria-label="Tipo cliente" style={{ display:'flex', flexWrap:'wrap', gap:4, padding:4, borderRadius:10, background:SURFACE, border:`1px solid ${LINE}` }}>
              {['ALL','ANCHOR','ALLIED','SCOUT'].map(t => (
                <button key={t} role="tab" aria-selected={tierFilter === t} onClick={() => setTierFilter(t)} style={segStyle(tierFilter === t)}>
                  {t === 'ALL' ? 'Tutti' : TIER_LABEL[t]}
                  {tierCount[t] != null && <span style={{ color:FAINT, fontVariantNumeric:NUMS }}> {tierCount[t]}</span>}
                </button>
              ))}
            </div>
            <label className="du-field" style={{ flex:'0 1 360px', minWidth:200, display:'flex', alignItems:'center', gap:10, height:40, padding:'0 14px', boxSizing:'border-box', borderRadius:10, background:SURFACE_2, border:`1px solid ${LINE}`, color:FAINT }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{ flexShrink:0 }}><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
              <input className="du-bare" aria-label="Cerca clienti" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca per nome, città, email, P.IVA, Codice Fiscale…"
                style={{ flex:1, minWidth:0, background:'none', border:0, outline:0, color:CREAM, font:'inherit', fontSize:13, padding:0 }}/>
              {search && <button aria-label="Svuota ricerca" onClick={() => setSearch('')} style={{ background:'none', border:0, padding:0, cursor:'pointer', color:MUTED, fontSize:16, lineHeight:1 }}>×</button>}
            </label>
          </div>

          {/* ── Filtri rapidi, categoria, ordinamento ── */}
          <div style={{ display:'flex', flexWrap:'wrap', gap:12, alignItems:'center', justifyContent:'space-between', marginBottom:16 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
              <span style={{ fontSize:12.5, color:FAINT, marginRight:6, fontVariantNumeric:NUMS }}>
                {sorted.length} {sorted.length === 1 ? 'cliente' : 'clienti'}{sorted.length !== enriched.length ? ` di ${enriched.length}` : ''}
              </span>
              <button aria-pressed={shopOnly} onClick={() => setShopOnly(v => !v)} style={toggleStyle(shopOnly)}><Dot c={SUCCESS}/>Shop attivo</button>
              <button aria-pressed={overdueOnly} onClick={() => setOverdueOnly(v => !v)} style={toggleStyle(overdueOnly)}><Dot c={ALERT}/>Con crediti scaduti</button>
              {(noOrdersCount > 0 || noOrders) && (
                <button aria-pressed={noOrders} onClick={() => setNoOrders(v => !v)} style={toggleStyle(noOrders)}>
                  Senza ordini <span style={{ color:FAINT, fontVariantNumeric:NUMS }}>{noOrdersCount}</span>
                </button>
              )}
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
              <select aria-label="Rating pagamenti" value={ratingFilter} onChange={e => setRatingFilter(e.target.value)} style={{ ...inp, width:'auto', cursor:'pointer', fontSize:13 }}>
                <option value="ALL">Tutti i rating</option>
                {['A','B','C','D','nd'].map(g => {
                  const n = enriched.filter(c => isCustomer(c) !== noOrders && c.rating.grade === g).length
                  return <option key={g} value={g}>{g === 'nd' ? 'Rating n.d.' : `Rating ${g}`} ({n})</option>
                })}
              </select>
              <select aria-label="Categoria" value={catFilter} onChange={e => setCatFilter(e.target.value)} style={{ ...inp, width:'auto', cursor:'pointer', fontSize:13 }}>
                <option value="ALL">Tutte le categorie</option>
                {DB_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <span style={{ fontSize:12.5, color:FAINT, marginLeft:6 }}>Ordina per</span>
              <select aria-label="Ordina per" value={sortKey} onChange={e => setSortKey(e.target.value)} style={{ ...inp, width:'auto', cursor:'pointer', fontSize:13 }}>
                {Object.entries(SORT_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <button onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')}
                title={sortDir === 'asc' ? 'Crescente' : 'Decrescente'} aria-label={sortDir === 'asc' ? 'Crescente' : 'Decrescente'}
                style={{ ...btnStyle(false), width:40, padding:0, color:MUTED }}>
                {sortDir === 'asc' ? '▲' : '▼'}
              </button>
            </div>
          </div>

          {/* ── Tabella clienti ── */}
          {sorted.length === 0 ? (
            <div style={{ textAlign:'center', padding:'48px 0', color:MUTED, fontSize:14 }}>
              Nessun cliente trovato con questi filtri
            </div>
          ) : (
            <div style={{ overflowX:'auto', border:`1px solid ${LINE}`, borderRadius:14, background:SURFACE }}>
              <table style={{ ...s.table, tableLayout:'fixed', minWidth:840 }}>
                <colgroup>
                  <col/>
                  <col style={{ width:210 }}/>
                  <col style={{ width:150 }}/>
                  <col style={{ width:120 }}/>
                  <col style={{ width:120 }}/>
                  <col style={{ width:44 }}/>
                </colgroup>
                <thead>
                  <tr>
                    <th style={{ ...th, paddingLeft:20 }}>Cliente</th>
                    <th style={th}>Tipo</th>
                    <th style={th}>Pagamenti</th>
                    <th style={{ ...th, textAlign:'right' }}>Ordini</th>
                    <th style={{ ...th, textAlign:'right' }}>Fatturato</th>
                    <th style={th}/>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map(c => {
                    const zona = [c.city, c.province, c.country && c.country !== 'Italia' ? c.country : null].filter(Boolean).join(' · ')
                    const sub  = [zona, c.email].filter(Boolean).join(' · ')
                    return (
                      <tr key={c.id} onClick={() => setSelectedId(c.id)} style={{ cursor:'pointer', transition:'background 0.15s' }} {...rowHover}>
                        <td style={{ ...td, paddingLeft:20 }}>
                          <div style={{ display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
                            <span style={{ fontSize:15, fontWeight:500, color:CREAM, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{c.name}</span>
                            {warnIds.has(c.id) && <span title="Criticità aperta" aria-label="Criticità aperta" style={{ width:7, height:7, borderRadius:'50%', background:ALERT, flexShrink:0 }}/>}
                          </div>
                          {sub && <div style={{ fontSize:12.5, color:FAINT, marginTop:3, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{sub}</div>}
                        </td>
                        <td style={td}>
                          <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                            <TierBadge tier={c.tier}/>
                            {c.category && <CatChip cat={c.category}/>}
                            {c.shop_attivo && <ShopChip/>}
                            {c.unlinkable.length > 0 && <span style={dotChip(ALERT)}>{c.unlinkable.length} da collegare</span>}
                          </div>
                        </td>
                        <td style={td}>
                          {/* In lista il profilo compare solo quando dice
                              qualcosa: un "da valutare" su ogni riga sarebbe
                              rumore, un credito scaduto no. */}
                          {(c.rating.grade !== 'nd')
                            ? <RatingBadge rating={c.rating} days={payerDays(c.payer)}/>
                            : <span style={{ color:FAINT }}>—</span>}
                        </td>
                        <td style={{ ...td, textAlign:'right' }}>
                          <div style={{ fontSize:14, fontWeight:500, color: c.confirmed.length > 0 ? CREAM : FAINT }}>{c.confirmed.length}</div>
                          <div style={{ fontSize:12.5, color:FAINT, marginTop:3, whiteSpace:'nowrap' }}>{c.lastOrder || '—'}</div>
                        </td>
                        <td style={{ ...td, textAlign:'right', fontSize:14, fontWeight:500, color: c.total > 0 ? CREAM : FAINT, whiteSpace:'nowrap' }}>
                          {c.total > 0 ? eur0(c.total) : '—'}
                        </td>
                        <td style={{ ...td, textAlign:'center', color:FAINT, fontSize:18 }}>›</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      </>
      )}

      {/* ── Scheda cliente a pagina intera ──────────────────────────── */}
      {selected && (() => {
        const zona = [selected.city, selected.province].filter(Boolean).join(' · ')
        const meta = [selected.contact, zona, selected.country && selected.country !== 'Italia' ? selected.country : null].filter(Boolean).join(' · ')
        const newSample = onNewSample ? () => { const client = selected; closeModal(); onNewSample(shipmentFromClient(client)) } : undefined
        const p = selected.payer
        const asideCard = { background:SURFACE, border:`1px solid ${LINE}`, borderRadius:14, padding:'22px 24px' }
        const asideLabel = { fontSize:12, letterSpacing:'0.1em', color:FAINT, textTransform:'uppercase' }
        const note = { fontSize:12.5, lineHeight:1.6, marginTop:12 }
        return (
        <div style={{ display:'flex', flexDirection:'column', gap:28 }}>
          {/* Barra azioni */}
          <div style={{ display:'flex', flexWrap:'wrap', gap:12, alignItems:'center', justifyContent:'space-between' }}>
            <button onClick={closeModal} style={{ background:'none', border:0, padding:0, cursor:'pointer', fontFamily:SANS, fontSize:13, color:MUTED }}>← Clienti</button>
            <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
              {newSample && <button style={btnStyle(false)} onClick={newSample}>+ Campioni</button>}
              <button style={btnStyle(false)} onClick={() => { closeModal(); onNewQuoteFromClient(clientPrefill(selected)) }}>+ Preventivo</button>
              <button style={btnStyle(true)} onClick={() => { closeModal(); onNewOrderFromClient(clientPrefill(selected)) }}>+ Ordine</button>
            </div>
          </div>

          {/* Testata, come l'editor ordine */}
          <header style={{ display:'flex', flexWrap:'wrap', alignItems:'flex-end', justifyContent:'space-between', gap:20, paddingBottom:24, borderBottom:`1px solid ${LINE}` }}>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:12, letterSpacing:'0.12em', color:FAINT }}>CLIENTE{selected.lastOrder ? ` · ULTIMO ORDINE ${selected.lastOrder}` : ''}</div>
              <h1 style={{ margin:'6px 0 10px', fontFamily:SERIF, fontWeight:500, fontSize:48, lineHeight:1.05, color:CREAM }}>{selected.name}</h1>
              <div style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:8, fontSize:13, color:MUTED }}>
                <TierBadge tier={selected.tier}/>
                {selected.category && <CatChip cat={selected.category}/>}
                {selected.shop_attivo && <ShopChip long/>}
                {meta && <span style={{ marginLeft:4 }}>{meta}</span>}
              </div>
            </div>
            <div style={{ display:'flex', gap:36 }}>
              <div><div style={asideLabel}>Ordini</div><div style={{ fontFamily:SERIF, fontSize:36, color:CREAM, fontVariantNumeric:NUMS }}>{selected.confirmed.length}</div></div>
              <div><div style={asideLabel}>Fatturato</div><div style={{ fontFamily:SERIF, fontSize:36, color:CREAM, fontVariantNumeric:NUMS, whiteSpace:'nowrap' }}>{selected.total > 0 ? eur0(selected.total) : '—'}</div></div>
            </div>
          </header>

          <div style={{ display:'flex', flexWrap:'wrap', gap:28, alignItems:'flex-start' }}>
            <div style={{ flex:'999 1 560px', minWidth:0, display:'flex', flexDirection:'column', gap:28 }}>

              {/* Anagrafica */}
              <Section first title="Anagrafica" action={!editForm && <button style={smallBtn} onClick={openEdit}>Modifica</button>}>
                {editForm ? (
                  <div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:16 }}>
                      <div style={{ gridColumn:'span 2' }}>
                        <label style={s.label}>Nome / Ragione Sociale *</label>
                        <input style={inp} value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name:e.target.value }))}/>
                      </div>
                      <div>
                        <label style={s.label}>Categoria</label>
                        <select style={{ ...inp, cursor:'pointer' }} value={editForm.category} onChange={e => setEditForm(f => ({ ...f, category:e.target.value }))}>
                          <option value="">— nessuna —</option>
                          {DB_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={s.label}>P.IVA</label>
                        <input style={inp} value={editForm.vat_number} onChange={e => setEditForm(f => ({ ...f, vat_number:e.target.value }))}/>
                      </div>
                      <div>
                        <label style={s.label}>Codice Fiscale</label>
                        <input style={inp} value={editForm.fiscal_code} onChange={e => setEditForm(f => ({ ...f, fiscal_code:e.target.value.toUpperCase() }))} placeholder="per ASD senza P.IVA"/>
                      </div>
                      <div>
                        <label style={s.label}>Email</label>
                        <input style={inp} type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email:e.target.value }))}/>
                      </div>
                      <div>
                        <label style={s.label}>Telefono</label>
                        <input style={inp} value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone:e.target.value }))}/>
                      </div>
                      <div>
                        <label style={s.label}>Referente</label>
                        <input style={inp} value={editForm.contact} onChange={e => setEditForm(f => ({ ...f, contact:e.target.value }))} placeholder="Es. Mario Rossi"/>
                      </div>
                      <div style={{ gridColumn:'span 2' }}>
                        <label style={s.label}>Indirizzo</label>
                        <input style={inp} value={editForm.address} onChange={e => setEditForm(f => ({ ...f, address:e.target.value }))} placeholder="Via Roma 1"/>
                      </div>
                      <div>
                        <label style={s.label}>Città</label>
                        <input style={inp} value={editForm.city} onChange={e => setEditForm(f => ({ ...f, city:e.target.value }))}/>
                      </div>
                      <div>
                        <label style={s.label}>Provincia</label>
                        <input style={inp} value={editForm.province} onChange={e => setEditForm(f => ({ ...f, province:e.target.value }))} placeholder="es. MI"/>
                      </div>
                      <div>
                        <label style={s.label}>Paese</label>
                        <input style={inp} value={editForm.country} onChange={e => setEditForm(f => ({ ...f, country:e.target.value }))}/>
                      </div>
                      <div style={{ gridColumn:'span 2', paddingTop:4 }}>
                        <Switch on={editForm.shop_attivo} onClick={() => setEditForm(f => ({ ...f, shop_attivo: !f.shop_attivo }))} label="Shop Online Attivo"/>
                      </div>
                    </div>
                    <div style={{ display:'flex', gap:8 }}>
                      <button style={btnStyle(true)} onClick={handleSave} disabled={editSaving || !editForm.name.trim()}>
                        {editSaving ? 'Salvataggio…' : 'Salva'}
                      </button>
                      <button style={btnStyle(false)} onClick={() => setEditForm(null)}>Annulla</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(200px, 1fr))', gap:'18px 24px' }}>
                    {selected.email      && <InfoField label="Email"    value={selected.email}/>}
                    {selected.phone      && <InfoField label="Telefono" value={selected.phone}/>}
                    {selected.contact    && <InfoField label="Referente" value={selected.contact}/>}
                    {selected.address    && <InfoField label="Indirizzo" value={selected.address}/>}
                    {selected.vat_number && <InfoField label="P.IVA"    value={selected.vat_number}/>}
                    {selected.fiscal_code && <InfoField label="Codice fiscale" value={selected.fiscal_code}/>}
                    {selected.city       && <InfoField label="Città"     value={selected.city}/>}
                    {selected.province   && <InfoField label="Provincia" value={selected.province}/>}
                    {selected.country    && <InfoField label="Paese"     value={selected.country}/>}
                    {!selected.email && !selected.phone && !selected.contact && !selected.vat_number && !selected.fiscal_code && (
                      <div style={{ gridColumn:'1 / -1', fontSize:13, color:FAINT }}>
                        Nessun dato anagrafico — clicca Modifica per aggiungere
                      </div>
                    )}
                    <div style={{ gridColumn:'1 / -1', paddingTop:16, borderTop:`1px solid ${LINE_SOFT}` }}>
                      <Switch on={selected.shop_attivo} onClick={() => onUpdateClient(selected.id, { shop_attivo: !selected.shop_attivo })} label="Shop Online Attivo"/>
                    </div>
                  </div>
                )}
              </Section>

              {/* Condizioni di pagamento: sezione con la propria modifica. Non
                  e' intuibile dover aprire tutta l'anagrafica per cambiare solo
                  queste, che sono la cosa che si ritocca piu' spesso. */}
              <Section title="Condizioni di pagamento"
                hint="Accordo commerciale concordato con il cliente: precompila le rate di un ordine nuovo."
                action={!termsForm && <button style={smallBtn} onClick={openTermsEdit}>Modifica</button>}>
                {termsForm ? (
                  <div>
                    <div style={{ marginBottom:14 }}>
                      <label style={s.label}>Modalità</label>
                      <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                        {TERMS_PRESETS.map(pr => (
                          <button key={pr.label} style={{ ...btnStyle(false), padding:'6px 12px', fontSize:12 }}
                            onClick={() => setTermsForm(f => ({ ...f, ...pr.apply(f) }))}>{pr.label}</button>
                        ))}
                      </div>
                      <div style={hint}>Precompila i campi qui sotto, che restano modificabili.</div>
                    </div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
                      <div>
                        <label style={s.label}>Acconto all'ordine %</label>
                        <input type="number" min="0" max="100" style={inp} value={termsForm.payment_deposit_percent}
                          onChange={e => setTermsForm(f => ({ ...f, payment_deposit_percent:e.target.value }))} placeholder="es. 50"/>
                        <div style={hint}>Quota richiesta alla conferma. Lascia vuoto se non chiedi acconto.</div>
                      </div>
                      <div>
                        <label style={s.label}>Solo per ordini oltre €</label>
                        <input type="number" min="0" style={inp} value={termsForm.payment_deposit_min_amount}
                          onChange={e => setTermsForm(f => ({ ...f, payment_deposit_min_amount:e.target.value }))} placeholder="es. 300"/>
                        <div style={hint}>Sotto questo importo l'acconto non si chiede: si incassa tutto in un'unica rata.</div>
                      </div>
                    </div>

                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
                      <div>
                        <label style={s.label}>Quando si paga il saldo</label>
                        <select style={inp} value={termsForm.payment_balance_due_mode}
                          onChange={e => setTermsForm(f => ({ ...f, payment_balance_due_mode:e.target.value }))}>
                          <option value="ordine">Alla conferma dell'ordine</option>
                          <option value="consegna">Alla consegna</option>
                          <option value="fissa">Data da concordare ogni volta</option>
                        </select>
                        <div style={hint}>
                          {termsForm.payment_balance_due_mode === 'ordine'
                            ? "Il cliente paga in anticipo: la scadenza parte dalla data dell'ordine."
                            : termsForm.payment_balance_due_mode === 'consegna'
                              ? 'La scadenza segue la consegna reale: se spedisci prima, scade prima.'
                              : 'Nessuna regola fissa: la scadenza si inserisce ordine per ordine.'}
                        </div>
                      </div>
                      {termsForm.payment_balance_due_mode !== 'fissa' && (
                        <div>
                          <label style={s.label}>Dopo quanti giorni</label>
                          <input type="number" min="0" style={inp} value={termsForm.payment_balance_offset_days}
                            onChange={e => setTermsForm(f => ({ ...f, payment_balance_offset_days:e.target.value }))} placeholder="0"/>
                          <div style={hint}>0 = subito. Es. 30 per un pagamento a trenta giorni.</div>
                        </div>
                      )}
                    </div>

                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
                      <div>
                        <label style={s.label}>Saldo in quante rate</label>
                        <select style={inp} value={termsForm.payment_installments}
                          onChange={e => setTermsForm(f => ({ ...f, payment_installments:parseInt(e.target.value) }))}>
                          {[1,2,3,4,5,6,8,10,12].map(n => <option key={n} value={n}>{n === 1 ? 'Unica soluzione' : `${n} rate`}</option>)}
                        </select>
                        <div style={hint}>La prima rata scade quando scadrebbe il saldo, le altre a seguire.</div>
                      </div>
                      {Number(termsForm.payment_installments) > 1 && (
                        <div>
                          <label style={s.label}>Ogni quanti giorni</label>
                          <input type="number" min="1" style={inp} value={termsForm.payment_installment_every_days}
                            onChange={e => setTermsForm(f => ({ ...f, payment_installment_every_days:e.target.value }))} placeholder="30"/>
                        </div>
                      )}
                    </div>

                    <div style={{ marginBottom:16 }}>
                      <label style={s.label}>Note</label>
                      <input style={inp} value={termsForm.payment_notes}
                        onChange={e => setTermsForm(f => ({ ...f, payment_notes:e.target.value }))} placeholder="Es. paga sempre a fine mese"/>
                    </div>

                    <div style={{ display:'flex', gap:8 }}>
                      <button style={btnStyle(true)} onClick={handleTermsSave} disabled={termsSaving}>
                        {termsSaving ? 'Salvataggio…' : 'Salva'}
                      </button>
                      <button style={btnStyle(false)} onClick={() => setTermsForm(null)}>Annulla</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(200px, 1fr))', gap:'18px 24px' }}>
                    <InfoField label="Acconto" value={
                      selected.payment_deposit_percent != null
                        ? `${selected.payment_deposit_percent}%${selected.payment_deposit_min_amount ? ` · solo per ordini oltre € ${Number(selected.payment_deposit_min_amount).toLocaleString('it-IT')}` : ''}`
                        : 'nessun acconto'
                    }/>
                    <InfoField label="Saldo" value={
                      (() => {
                        const mode = selected.payment_balance_due_mode || 'consegna'
                        const gg = selected.payment_balance_offset_days
                        if (mode === 'fissa') return 'Data da concordare ogni volta'
                        const base = mode === 'ordine' ? "Alla conferma dell'ordine" : 'Alla consegna'
                        return gg ? `${base} + ${gg}gg` : base
                      })()
                    }/>
                    <InfoField label="Rate del saldo" value={
                      (parseInt(selected.payment_installments) || 1) > 1
                        ? `${selected.payment_installments} rate ogni ${selected.payment_installment_every_days || 30} gg`
                        : 'Unica soluzione'
                    }/>
                    {selected.payment_notes && <div style={{ gridColumn:'1 / -1' }}><InfoField label="Note" value={selected.payment_notes}/></div>}
                  </div>
                )}
              </Section>

              {/* Criticità: note interne sul club, collegate al modello quando
                  riguardano il prodotto. Ricompaiono negli ordini del club. */}
              {selected.id && (
                <ClientIssuesSection Section={Section} actionStyle={smallBtn}
                  clientId={selected.id} clientName={selected.name} orders={selected.allOrders}
                  onChange={() => fetchAllClientIssues().then(setAllIssues)}/>
              )}

              {/* Ordini da collegare */}
              {selected.unlinkable.length > 0 && (
                <Section title="Ordini da collegare" count={selected.unlinkable.length}
                  hint={<>Questi ordini hanno il nome corrispondente ma non sono ancora collegati via <code style={{ color:MUTED }}>client_id</code>.</>}
                  action={selected.unlinkable.length > 1 && (
                    <button style={{ ...smallBtn, color:ALERT }} disabled={linking} onClick={handleLinkAll}>
                      {linking ? 'Collegamento…' : `Collega tutti (${selected.unlinkable.length})`}
                    </button>
                  )}>
                  <div style={{ overflowX:'auto', border:`1px solid ${ALERT_LINE}`, borderRadius:14, background:SURFACE }}>
                    <table style={s.table}>
                      <thead>
                        <tr>{['Codice','Data','Stato','Totale',''].map((h, i) => <th key={i} style={{ ...th, textAlign: h === 'Totale' ? 'right' : 'left' }}>{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {selected.unlinkable.map(o => {
                          const { total:tot } = paymentSummary(o)
                          return (
                            <tr key={o.id}>
                              <td style={{ ...td, whiteSpace:'nowrap', fontSize:13, color:MUTED }}>{o.id}</td>
                              <td style={{ ...td, fontSize:13, color:MUTED }}>{o.date}</td>
                              <td style={td}><span style={badgeStyle(o.status)}>{statusLabel(o.status)}</span></td>
                              <td style={{ ...td, textAlign:'right', fontSize:14, fontWeight:500, color:CREAM, whiteSpace:'nowrap' }}>{formatEuro(tot)}</td>
                              <td style={{ ...td, textAlign:'right' }}>
                                <button style={{ ...smallBtn, cursor: linking ? 'wait' : 'pointer' }} disabled={linking} onClick={() => handleLinkOne(o.id)}>
                                  {linking ? '…' : 'Collega'}
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </Section>
              )}

              {/* Storico Commerciale — tutti gli ordini/preventivi collegati,
                  qualunque sia lo stato (attivo, perso, in standby, confermato),
                  in un'unica vista invece di due tabelle separate. */}
              {selected.allOrders.length > 0 && (
                <Section title="Storico commerciale" count={selected.allOrders.length}>
                  <CommercialHistory orders={selected.allOrders} margins={kitMargins}
                    onOpen={onOpenOrder ? (o) => { closeModal(); onOpenOrder(o) } : (o) => { setEditOrder(o); setView('new'); closeModal() }}/>
                </Section>
              )}

              {/* Campionature */}
              <SampleTimeline
                shipments={selected.samples}
                onNew={newSample}
                emptyText="Nessun campione inviato a questo cliente"/>

              {/* Attività — lo storico pre-vendita registrato quando questo
                  club era ancora un prospect, se il collegamento esiste.
                  Compressa di default: serve solo come contesto. */}
              {linkedActs.length > 0 && (
                <Section title="Attività" count={linkedActs.length}
                  action={<button onClick={() => setActsOpen(o => !o)} style={{ background:'none', border:0, padding:0, cursor:'pointer', fontFamily:SANS, fontSize:13, color:BRASS }}>{actsOpen ? 'Comprimi ▴' : 'Mostra tutte ▾'}</button>}>
                  {!actsOpen && (
                    <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:MUTED, minWidth:0 }}>
                      <span style={{ display:'inline-flex' }}><ActIcon type={linkedActs[0].type} size={13}/></span>
                      <span style={{ whiteSpace:'nowrap' }}>Ultima: {activityLabel(linkedActs[0])} · {fmtDay(actDay(linkedActs[0]))}</span>
                      {linkedActs[0].outcome && <OutcomeBadge outcome={linkedActs[0].outcome}/>}
                    </div>
                  )}
                  {actsOpen && (
                    <div style={{ borderTop:`1px solid ${LINE_SOFT}` }}>
                      {linkedActs.map(act => (
                        <div key={act.id} style={{ padding:'14px 4px', borderBottom:`1px solid ${LINE_SOFT}` }}>
                          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10 }}>
                            <span style={{ fontSize:13, color:MUTED, display:'inline-flex', alignItems:'center', gap:8 }}>
                              <ActIcon type={act.type}/>{activityLabel(act)}
                              {act.outcome && <OutcomeBadge outcome={act.outcome}/>}
                            </span>
                            <span style={{ fontSize:12.5, color:FAINT, fontVariantNumeric:NUMS }}>{fmtDay(actDay(act))}</span>
                          </div>
                          {act.content && <div style={{ fontSize:14, color:CREAM, marginTop:6, lineHeight:1.6 }}>{act.content}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
              )}

              {/* Attivo sul cliente: schede Production Sheet e progetti
                  Kit Builder collegati, con il link alla loro app. */}
              {selected.id && (
                <section style={{ paddingTop:28, borderTop:`1px solid ${LINE}` }}>
                  <ClientWorkspace clientId={selected.id}
                    prospectIds={prospects.filter(p => p.client_id === selected.id).map(p => p.id)}
                    orders={selected.allOrders}/>
                </section>
              )}
            </div>

            {/* ── Colonna laterale: pagamenti e numeri ── */}
            <aside style={{ flex:'1 1 300px', minWidth:0, display:'flex', flexDirection:'column', gap:20 }}>
              <div style={asideCard}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, flexWrap:'wrap', marginBottom:18 }}>
                  <div style={asideLabel}>Rating pagamenti</div>
                  <RatingBadge rating={selected.rating}/>
                </div>
                <div style={{ fontSize:12.5, color:MUTED, marginTop:-8, marginBottom:14, lineHeight:1.5 }}>
                  {selected.rating.title}: {selected.rating.reason}.
                  {selected.rating.grade !== 'nd' && <> Misura solo il rispetto delle scadenze concordate: le dilazioni concesse non lo abbassano.</>}
                </div>
                {[
                  { l:'Ritardo tipico',
                    v: payerDays(p) || '—',
                    c: p.typical === null ? FAINT : p.typical > 0 ? ALERT : SUCCESS,
                    sub: p.count > 0 ? `su ${p.count} ${p.count === 1 ? 'incasso' : 'incassi'}` : `servono ${MIN_INCASSI_PER_GIUDIZIO} incassi` },
                  { l:'Ritardo peggiore',
                    v: p.worst === null ? '—' : p.worst > 0 ? `+${p.worst} gg` : '0 gg',
                    c: p.worst > 0 ? ALERT : FAINT },
                  { l:'Scaduto oggi',
                    v: p.hasOverdue ? formatEuro(p.openAmount) : '—',
                    c: p.hasOverdue ? ALERT : FAINT,
                    sub: p.hasOverdue ? `da ${p.openDays}gg` : null, subC: ALERT },
                ].map(r => (
                  <div key={r.l} style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:12, padding:'10px 0', borderTop:`1px solid ${LINE_SOFT}` }}>
                    <span style={{ fontSize:13, color:MUTED }}>{r.l}</span>
                    <span style={{ textAlign:'right', fontVariantNumeric:NUMS }}>
                      <span style={{ fontSize:14, fontWeight:500, color:r.c }}>{r.v}</span>
                      {r.sub && <span style={{ display:'block', fontSize:12, color:r.subC || FAINT, marginTop:2 }}>{r.sub}</span>}
                    </span>
                  </div>
                ))}

                {p.suspect > 0 && (
                  <div style={{ ...note, color:ALERT }}>
                    {p.suspect} {p.suspect === 1 ? 'rata ha' : 'rate hanno'} una scadenza
                    incoerente con la data dell'ordine — quasi sempre un anno digitato male:
                    {p.suspect === 1 ? ' resta fuori' : ' restano fuori'} dal calcolo finche' non
                    {p.suspect === 1 ? ' viene corretta' : ' vengono corrette'} dal pannello pagamenti.
                  </div>
                )}
                {p.unverified > 0 && (
                  <div style={{ ...note, color:FAINT }}>
                    {p.unverified} {p.unverified === 1 ? 'incasso e\' registrato' : 'incassi sono registrati'} ma
                    con la data di scadenza al posto di quella di pagamento, ereditata dall'archivio precedente:
                    {p.unverified === 1 ? ' non concorre' : ' non concorrono'} al profilo finche\' non si conosce il giorno reale.
                  </div>
                )}
              </div>

              {selected.habits && (() => {
                const h = selected.habits
                const saldo = h.splitOrders > 0
                  ? `${h.rateTipiche} rate${h.rataMedia ? ` da ${eur0(h.rataMedia)}` : ''}`
                  : 'unica soluzione'
                return (
                  <div style={asideCard}>
                    <div style={{ ...asideLabel, marginBottom:6 }}>Come paga</div>
                    <div style={{ fontSize:12.5, color:FAINT, lineHeight:1.5, marginBottom:8 }}>
                      Numeri senza voto: dicono quanto il cliente pesa sulla cassa, pesati sull'importo degli ordini.
                    </div>
                    {[
                      { l:'Quota in acconto', v: `${h.depositShare}%`, sub: 'del fatturato, alla conferma' },
                      { l:'Saldo', v: saldo, sub: h.splitOrders > 0 ? `rateizzato su ${h.splitOrders} ${h.splitOrders === 1 ? 'ordine' : 'ordini'} su ${h.orders}` : `su ${h.orders} ${h.orders === 1 ? 'ordine' : 'ordini'}` },
                      { l:'Incasso medio', v: h.daysToCash === null ? '—' : `${h.daysToCash} gg`, sub: 'dalla data dell\'ordine' },
                      { l:'Prima della consegna', v: h.beforeDelivery === null ? '—' : `${h.beforeDelivery}%`, sub: 'incassato o in scadenza' },
                    ].map(r => (
                      <div key={r.l} style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:12, padding:'10px 0', borderTop:`1px solid ${LINE_SOFT}` }}>
                        <span style={{ fontSize:13, color:MUTED }}>{r.l}</span>
                        <span style={{ textAlign:'right', fontVariantNumeric:NUMS }}>
                          <span style={{ fontSize:14, fontWeight:500, color:CREAM }}>{r.v}</span>
                          {r.sub && <span style={{ display:'block', fontSize:12, color:FAINT, marginTop:2 }}>{r.sub}</span>}
                        </span>
                      </div>
                    ))}
                    {h.moreInstallments && (
                      <div style={{ ...note, color:ALERT }}>
                        Rateizzazione in aumento: l'ultimo ordine ({h.lastOrder.id}) ha il saldo in {h.lastOrder.installments} rate,
                        più di ordini precedenti di importo uguale o maggiore. Spesso è il primo segnale di tensione di cassa.
                      </div>
                    )}
                  </div>
                )
              })()}

              <div style={asideCard}>
                <div style={{ ...asideLabel, marginBottom:10 }}>Numeri</div>
                {[
                  { l:'Fatturato',     v: selected.total    > 0 ? formatEuro(selected.total) : '—', c:CREAM },
                  { l:'Istituzionale', v: selected.totalIst > 0 ? eur0(selected.totalIst) : '—', c:CREAM },
                  { l:'Soci / Shop',   v: selected.totalSoci > 0 ? eur0(selected.totalSoci) : '—', c:MUTED },
                  { l:'Pezzi',         v: selected.pieces || 0, c:CREAM },
                  { l:'Campioni',      v: selected.sampleInv > 0 ? euro(selected.sampleInv) : '—', c: selected.sampleInv > 0 ? ALERT : FAINT },
                ].map((r, i) => (
                  <div key={r.l} style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:12, padding:'10px 0', borderTop: i ? `1px solid ${LINE_SOFT}` : 'none' }}>
                    <span style={{ fontSize:13, color:MUTED }}>{r.l}</span>
                    <span style={{ fontSize:14, fontWeight:500, color:r.c, fontVariantNumeric:NUMS, whiteSpace:'nowrap' }}>{r.v}</span>
                  </div>
                ))}
              </div>

              {/* Andamento: fatturato per anno, ritmo, modelli più ordinati */}
              {selected.confirmed.length > 0 && (
                <div style={asideCard}>
                  <div style={{ ...asideLabel, marginBottom:4 }}>Andamento</div>
                  <ClientInsights orders={selected.allOrders} label={{ fontSize:12, color:FAINT }}/>
                </div>
              )}
            </aside>
          </div>
        </div>
        )
      })()}

      {/* ── Nuovo cliente modal ───────────────────────────────────── */}
      {newForm && (
        <div style={{ position:'fixed', top:0, left:0, right:0, bottom:0, background:OVERLAY, zIndex:500, display:'flex', alignItems:'center', justifyContent:'center', padding:'40px 20px' }}
          onClick={() => setNewForm(null)}>
          <div role="dialog" aria-label="Nuovo cliente" style={{ background:SURFACE, border:`1px solid ${LINE_STRONG}`, borderRadius:16, width:'100%', maxWidth:560, padding:32, maxHeight:'100%', overflowY:'auto', boxSizing:'border-box' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ fontFamily:SERIF, fontSize:28, fontWeight:500, color:CREAM, marginBottom:22 }}>Nuovo Cliente</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:20 }}>
              <div style={{ gridColumn:'span 2' }}>
                <label style={s.label}>Nome / Ragione Sociale *</label>
                <input style={inp} value={newForm.name} autoFocus
                  onChange={e => setNewForm(f => ({ ...f, name:e.target.value }))}
                  onKeyDown={e => e.key === 'Enter' && handleCreateNew()}/>
              </div>
              <div>
                <label style={s.label}>Categoria</label>
                <select style={{ ...inp, cursor:'pointer' }} value={newForm.category} onChange={e => setNewForm(f => ({ ...f, category:e.target.value }))}>
                  <option value="">— nessuna —</option>
                  {DB_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label style={s.label}>P.IVA</label>
                <input style={inp} value={newForm.vat_number} onChange={e => setNewForm(f => ({ ...f, vat_number:e.target.value }))}/>
              </div>
              <div>
                <label style={s.label}>Codice Fiscale</label>
                <input style={inp} value={newForm.fiscal_code} onChange={e => setNewForm(f => ({ ...f, fiscal_code:e.target.value.toUpperCase() }))} placeholder="per ASD senza P.IVA"/>
              </div>
              <div>
                <label style={s.label}>Email</label>
                <input style={inp} type="email" value={newForm.email} onChange={e => setNewForm(f => ({ ...f, email:e.target.value }))}/>
              </div>
              <div>
                <label style={s.label}>Telefono</label>
                <input style={inp} value={newForm.phone} onChange={e => setNewForm(f => ({ ...f, phone:e.target.value }))}/>
              </div>
              <div>
                <label style={s.label}>Referente</label>
                <input style={inp} value={newForm.contact} onChange={e => setNewForm(f => ({ ...f, contact:e.target.value }))} placeholder="Es. Mario Rossi"/>
              </div>
              <div style={{ gridColumn:'span 2' }}>
                <label style={s.label}>Indirizzo</label>
                <input style={inp} value={newForm.address} onChange={e => setNewForm(f => ({ ...f, address:e.target.value }))} placeholder="Via Roma 1"/>
              </div>
              <div>
                <label style={s.label}>Città</label>
                <input style={inp} value={newForm.city} onChange={e => setNewForm(f => ({ ...f, city:e.target.value }))}/>
              </div>
              <div>
                <label style={s.label}>Provincia</label>
                <input style={inp} value={newForm.province} onChange={e => setNewForm(f => ({ ...f, province:e.target.value }))} placeholder="es. MI"/>
              </div>
              <div>
                <label style={s.label}>Paese</label>
                <input style={inp} value={newForm.country} onChange={e => setNewForm(f => ({ ...f, country:e.target.value }))}/>
              </div>
            </div>
            <div style={{ display:'flex', gap:8, justifyContent:'flex-end' }}>
              <button style={btnStyle(false)} onClick={() => setNewForm(null)}>Annulla</button>
              <button style={btnStyle(true)} onClick={handleCreateNew} disabled={newSaving || !newForm.name.trim()}>
                {newSaving ? 'Salvataggio…' : 'Crea Cliente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
