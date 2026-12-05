import { useState } from 'react'
import { GOLD, MUTED, CREAM, CLAY, BORDER, GREEN, CLAY_TEXT, GREEN_TEXT } from '../tokens.js'
import { s, badgeStyle, btnStyle, btnGoldStyle } from '../tokens.js'
import StatCard from '../components/StatCard.jsx'
import SampleTimeline from '../components/SampleTimeline.jsx'
import CommercialHistory from '../components/CommercialHistory.jsx'
import ClientWorkspace from '../components/ClientWorkspace.jsx'
import ActIcon from '../components/ActIcon.jsx'
import { OutcomeBadge } from '../components/ProspectActivities.jsx'
import { activityLabel, doneActivities, fmtDay, actDay } from '../lib/activities.js'
import { shipmentFromClient } from '../components/SampleModal.jsx'
import { paymentSummary } from '../utils/helpers.js'
import { euro } from '../utils/samples.js'
import { enrichClient } from '../lib/clientStats.js'
import { PAYER_LEVELS, MIN_INCASSI_PER_GIUDIZIO } from '../utils/payments.js'


const TIER_COLORS = {
  ANCHOR: { bg: 'rgba(184,150,90,0.25)', color: GOLD,      border: 'rgba(184,150,90,0.45)' },
  ALLIED: { bg: 'rgba(90,130,184,0.25)', color: '#8fbcf0', border: 'rgba(90,130,184,0.45)' },
  SCOUT:  { bg: 'rgba(196,98,58,0.21)',  color: CLAY_TEXT,      border: 'rgba(196,98,58,0.39)'  },
}
const chipStyle = (active, tc) => ({
  padding:'7px 12px', borderRadius:4, fontSize:11, letterSpacing:1.5, textTransform:'uppercase',
  cursor:'pointer', fontWeight:600, transition:'all 0.15s', whiteSpace:'nowrap',
  background: active ? (tc?.bg || 'rgba(184,150,90,0.25)') : 'rgba(255,255,255,0.06)',
  color:      active ? (tc?.color || GOLD) : MUTED,
  border:     `1px solid ${active ? (tc?.border || 'rgba(184,150,90,0.45)') : BORDER}`,
})

const CAT_COLORS = {
  club:          { bg: 'rgba(90,130,184,0.21)', color: '#8fbcf0', border: 'rgba(90,130,184,0.39)' },
  retailer:      { bg: 'rgba(184,150,90,0.21)', color: GOLD,      border: 'rgba(184,150,90,0.39)' },
  distributor:   { bg: 'rgba(74,158,110,0.21)', color: GREEN_TEXT,     border: 'rgba(74,158,110,0.39)' },
  private_label: { bg: 'rgba(180,140,50,0.21)', color: '#f0d47e', border: 'rgba(180,140,50,0.39)' },
  partnership:   { bg: 'rgba(196,98,58,0.21)',  color: CLAY_TEXT,      border: 'rgba(196,98,58,0.39)'  },
}
const DB_CATEGORIES = ['club', 'retailer', 'distributor', 'private_label', 'partnership']

function TierBadge({ tier }) {
  const tc = TIER_COLORS[tier] || TIER_COLORS.SCOUT
  return (
    <span style={{ display:'inline-block', padding:'3px 10px', borderRadius:2, fontSize:11, letterSpacing:2, background:tc.bg, color:tc.color, border:`1px solid ${tc.border}` }}>
      {tier}
    </span>
  )
}

// Il profilo pagatore non si digita: e' calcolato dallo storico incassi e si
// aggiorna da se'. L'etichetta serve a scorrere, il numero di giorni accanto
// dice quanto — "+18gg su 6 incassi" fa decidere, "due stelle" no.
const PAYER_COLORS = {
  sconosciuto: { bg:'rgba(138,143,156,0.14)', color:MUTED,     border:'rgba(138,143,156,0.33)' },
  puntuale:    { bg:'rgba(74,158,110,0.21)',  color:GREEN_TEXT,     border:'rgba(74,158,110,0.39)'   },
  lieve:       { bg:'rgba(184,150,90,0.17)',  color:GOLD,      border:'rgba(184,150,90,0.39)'   },
  sistematico: { bg:'rgba(196,98,58,0.21)',   color:CLAY_TEXT,      border:'rgba(196,98,58,0.39)'    },
  critico:     { bg:'rgba(239,68,68,0.21)',   color:'#ff8585', border:'rgba(239,68,68,0.45)'   },
}

function PayerBadge({ payer, compact = false }) {
  if (!payer) return null
  const pc = PAYER_COLORS[payer.level] || PAYER_COLORS.sconosciuto
  const giorni = payer.typical === null ? null
    : payer.typical === 0 ? '0 gg'
    : payer.typical < 0   ? `${payer.typical} gg`
    : `+${payer.typical} gg`
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'3px 10px', borderRadius:2, fontSize:11, letterSpacing:1.5, background:pc.bg, color:pc.color, border:`1px solid ${pc.border}`, whiteSpace:'nowrap' }}>
      <span style={{ width:6, height:6, borderRadius:'50%', background:pc.color, flexShrink:0 }}/>
      {compact && giorni ? giorni : PAYER_LEVELS[payer.level]?.label}
      {!compact && giorni && <span style={{ opacity:0.75 }}>· {giorni}</span>}
    </span>
  )
}

function CatChip({ cat }) {
  if (!cat) return null
  const cc = CAT_COLORS[cat] || {}
  return (
    <span style={{ display:'inline-block', padding:'2px 8px', borderRadius:2, fontSize:11, letterSpacing:1, background:cc.bg||'rgba(255,255,255,0.1)', color:cc.color||MUTED, border:`1px solid ${cc.border||BORDER}` }}>
      {cat}
    </span>
  )
}

function InfoField({ label, value }) {
  return (
    <div>
      <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:3 }}>{label}</div>
      <div style={{ fontSize:13, color:CREAM }}>{value}</div>
    </div>
  )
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

  return (
    <div>
      {!selected && (
      <>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div>
          <div style={s.pageTitle}>Clienti</div>
          <div style={s.pageSub}>Anagrafica e storico commerciale</div>
        </div>
        <button style={{ ...btnGoldStyle, marginTop:8 }}
          onClick={() => setNewForm({ name:'', category:'', city:'', province:'', country:'Italia', vat_number:'', fiscal_code:'', email:'', phone:'', address:'', contact:'' })}>
          + Nuovo Cliente
        </button>
      </div>

      <div style={s.grid4}>
        <StatCard label="Clienti in Archivio" value={customerCount} sub={noOrdersCount ? `+ ${noOrdersCount} senza ordini` : undefined}/>
        <StatCard label="Fatturato Totale"     value={`${totalRevenue.toLocaleString('it-IT',{maximumFractionDigits:0})} €`} accent sub="Ordini confermati"/>
        <StatCard label="ANCHOR"               value={anchorCount} sub="Fatturato ≥ 4.000 €"/>
        <StatCard label="ALLIED"               value={alliedCount} sub="Fatturato ≥ 1.000 €"/>
      </div>

      <div style={s.divider}/>

      {clients.length === 0 ? (
        <div style={{ textAlign:'center', padding:'60px 0', color:MUTED }}>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:24 }}>Nessun cliente ancora</div>
          <div style={{ fontSize:12, marginTop:8 }}>Clicca "+ Nuovo Cliente" per aggiungerne uno</div>
        </div>
      ) : (
        <>
          {/* ── Toolbar: ricerca + filtri ── */}
          <div style={{ display:'flex', gap:12, alignItems:'center', flexWrap:'wrap', marginBottom:16 }}>
            <div style={{ position:'relative', flex:'1 1 260px', minWidth:220 }}>
              <span style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:MUTED, fontSize:13, pointerEvents:'none' }}>⌕</span>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca per nome, città, email, P.IVA, Codice Fiscale…"
                style={{ ...inp, paddingLeft:32, paddingRight:28 }}/>
              {search && (
                <span onClick={() => setSearch('')} style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', color:MUTED, fontSize:16, cursor:'pointer', lineHeight:1 }}>×</span>
              )}
            </div>
            <div style={{ display:'flex', gap:6 }}>
              {['ALL','ANCHOR','ALLIED','SCOUT'].map(t => (
                <button key={t} onClick={() => setTierFilter(t)} style={chipStyle(tierFilter === t, t === 'ALL' ? null : TIER_COLORS[t])}>
                  {t === 'ALL' ? 'Tutti' : t}
                </button>
              ))}
            </div>
            <select value={catFilter} onChange={e => setCatFilter(e.target.value)} style={{ ...inp, width:'auto', cursor:'pointer' }}>
              <option value="ALL">Tutte le categorie</option>
              {DB_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          {/* Contatore + ordinamento */}
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, marginBottom:12, flexWrap:'wrap' }}>
            {/* Filtri rapidi sulla stessa riga del contatore: nella toolbar
                sopra, con i testi a 11px, andavano a capo in ordine sparso. */}
            <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
              <div style={{ fontSize:11, letterSpacing:1, color:MUTED, marginRight:6 }}>
                {sorted.length} {sorted.length === 1 ? 'cliente' : 'clienti'}{sorted.length !== enriched.length ? ` di ${enriched.length}` : ''}
              </div>
              <button onClick={() => setShopOnly(v => !v)} style={chipStyle(shopOnly, { bg:'rgba(74,158,110,0.25)', color:GREEN_TEXT, border:'rgba(74,158,110,0.45)' })}>
                ● Shop attivo
              </button>
              <button onClick={() => setOverdueOnly(v => !v)} style={chipStyle(overdueOnly, { bg:'rgba(239,68,68,0.21)', color:'#ff8585', border:'rgba(239,68,68,0.45)' })}>
                ● Con crediti scaduti
              </button>
              {(noOrdersCount > 0 || noOrders) && (
                <button onClick={() => setNoOrders(v => !v)} style={chipStyle(noOrders, null)}>
                  Senza ordini ({noOrdersCount})
                </button>
              )}
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <span style={{ fontSize:11, letterSpacing:2, color:MUTED, textTransform:'uppercase' }}>Ordina per</span>
              <select value={sortKey} onChange={e => setSortKey(e.target.value)} style={{ ...inp, width:'auto', cursor:'pointer', padding:'7px 10px' }}>
                {Object.entries(SORT_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <button onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')}
                title={sortDir === 'asc' ? 'Crescente' : 'Decrescente'}
                style={{ ...chipStyle(false), padding:'7px 11px', fontSize:12, color:GOLD, borderColor:'rgba(184,150,90,0.45)' }}>
                {sortDir === 'asc' ? '▲' : '▼'}
              </button>
            </div>
          </div>

          {/* Card clienti */}
          {sorted.length === 0 ? (
            <div style={{ textAlign:'center', padding:'48px 0', color:MUTED, fontStyle:'italic' }}>
              Nessun cliente trovato con questi filtri
            </div>
          ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
              {sorted.map(c => {
                const zona = [c.city, c.province, c.country && c.country !== 'Italia' ? c.country : null].filter(Boolean).join(' · ')
                const sub  = [zona, c.email].filter(Boolean).join('  ·  ')
                return (
                  <div key={c.id} className="du-card" onClick={() => setSelectedId(c.id)}
                    style={{ display:'flex', alignItems:'center', gap:20, padding:'16px 22px', background:'rgba(255,255,255,0.05)', border:`1px solid ${BORDER}`, borderRadius:10, cursor:'pointer', flexWrap:'wrap' }}>

                    {/* Nome + badge + dettagli */}
                    <div style={{ flex:'1 1 260px', minWidth:0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
                        <span style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:20, color:CREAM, letterSpacing:0.5 }}>{c.name}</span>
                        <TierBadge tier={c.tier}/>
                        {c.category && <CatChip cat={c.category}/>}
                        {/* In lista il profilo compare solo quando dice
                            qualcosa: un "da valutare" su ogni riga sarebbe
                            rumore, un credito scaduto no. */}
                        {(c.payer.level !== 'sconosciuto' || c.payer.hasOverdue) && <PayerBadge payer={c.payer}/>}
                        {c.shop_attivo && (
                          <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:11, letterSpacing:1, color:GREEN_TEXT, background:'rgba(74,158,110,0.17)', border:'1px solid rgba(74,158,110,0.39)', padding:'2px 8px', borderRadius:2 }}>
                            <span style={{ width:6, height:6, borderRadius:'50%', background:GREEN }}/>SHOP
                          </span>
                        )}
                        {c.unlinkable.length > 0 && (
                          <span style={{ fontSize:11, letterSpacing:1, color:CLAY_TEXT, background:'rgba(196,98,58,0.14)', border:'1px solid rgba(196,98,58,0.39)', padding:'2px 6px', borderRadius:2 }}>
                            {c.unlinkable.length} da collegare
                          </span>
                        )}
                      </div>
                      {sub && (
                        <div style={{ fontSize:11, color:MUTED, marginTop:5, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                          {sub}
                        </div>
                      )}
                    </div>

                    {/* Ordini */}
                    <div style={{ textAlign:'right', flexShrink:0, width:64 }}>
                      <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:2 }}>ORDINI</div>
                      <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:18, color: c.confirmed.length > 0 ? CREAM : MUTED }}>{c.confirmed.length}</div>
                    </div>

                    {/* Ultimo ordine */}
                    <div style={{ textAlign:'right', flexShrink:0, width:128 }}>
                      <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:2, whiteSpace:'nowrap' }}>ULTIMO ORDINE</div>
                      <div style={{ fontSize:13, color: c.lastOrder ? CREAM : MUTED }}>{c.lastOrder || '—'}</div>
                    </div>

                    {/* Fatturato */}
                    <div style={{ textAlign:'right', flexShrink:0, width:120 }}>
                      <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:2 }}>FATTURATO</div>
                      <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:20, color: c.total > 0 ? GOLD : MUTED }}>
                        {c.total > 0 ? `€ ${c.total.toLocaleString('it-IT',{maximumFractionDigits:0})}` : '—'}
                      </div>
                    </div>

                    {/* Affordance apertura */}
                    <div style={{ flexShrink:0, color:GOLD, fontSize:20, lineHeight:1, opacity:0.5 }}>›</div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
      </>
      )}

      {/* ── Scheda cliente a pagina intera ──────────────────────────── */}
      {selected && (
        <div>
          <button onClick={closeModal}
            style={{ background:'none', border:'none', color:GOLD, fontSize:11, letterSpacing:1.5, cursor:'pointer', padding:0, marginBottom:16, display:'inline-flex', alignItems:'center', gap:6 }}>
            ← Torna ai Clienti
          </button>
          <div style={{ background:'#1e2d50', border:`1px solid ${BORDER}`, borderRadius:14, overflow:'hidden' }}>

            {/* Header */}
            <div style={{ background:'rgba(255,255,255,0.06)', padding:'24px 32px', borderBottom:`1px solid ${BORDER}`, display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
              <div>
                <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:28, color:CREAM, letterSpacing:2 }}>{selected.name}</div>
                <div style={{ display:'flex', alignItems:'center', gap:10, marginTop:8, flexWrap:'wrap' }}>
                  <TierBadge tier={selected.tier}/>
                  {selected.category && <CatChip cat={selected.category}/>}
                  {(selected.city || selected.province) && (
                    <span style={{ fontSize:11, color:MUTED }}>
                      {[selected.city, selected.province].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {selected.country && selected.country !== 'Italia' && (
                    <span style={{ fontSize:11, color:MUTED }}>{selected.country}</span>
                  )}
                  {selected.shop_attivo && (
                    <span style={{ fontSize:11, letterSpacing:2, color:GREEN_TEXT, background:'rgba(74,158,110,0.17)', border:'1px solid rgba(74,158,110,0.39)', padding:'2px 8px', borderRadius:2 }}>SHOP ATTIVO</span>
                  )}
                </div>
              </div>
              <div style={{ display:'flex', gap:10, alignItems:'center' }}>
                {onNewSample && (
                  <button style={{ ...btnStyle(false) }} onClick={() => {
                    const client = selected
                    closeModal()
                    onNewSample(shipmentFromClient(client))
                  }}>+ Campioni</button>
                )}
                <button style={{ ...btnStyle(false), border:`1px solid ${CLAY}`, color:CLAY_TEXT }} onClick={() => {
                  closeModal()
                  onNewQuoteFromClient(clientPrefill(selected))
                }}>+ Preventivo</button>
                <button style={btnStyle(true)} onClick={() => {
                  closeModal()
                  onNewOrderFromClient(clientPrefill(selected))
                }}>+ Ordine</button>
                <button onClick={closeModal} style={{ background:'none', border:'none', color:MUTED, fontSize:24, cursor:'pointer', lineHeight:1 }}>×</button>
              </div>
            </div>

            <div style={{ padding:'24px 32px' }}>

              {/* Anagrafica */}
              <div style={{ ...s.card, marginBottom:20 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: editForm ? 16 : 12 }}>
                  <div style={s.cardTitle}>Anagrafica</div>
                  {!editForm && (
                    <button style={{ ...btnStyle(false), padding:'4px 14px', fontSize:11 }} onClick={openEdit}>Modifica</button>
                  )}
                </div>

                {editForm ? (
                  <div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:14 }}>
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
                      <div style={{ gridColumn:'span 2', display:'flex', alignItems:'center', gap:12, paddingTop:4 }}>
                        <div onClick={() => setEditForm(f => ({ ...f, shop_attivo: !f.shop_attivo }))}
                          style={{ width:40, height:22, borderRadius:11, position:'relative', cursor:'pointer', background: editForm.shop_attivo ? GREEN : 'rgba(255,255,255,0.17)', transition:'background 0.2s', flexShrink:0 }}>
                          <div style={{ position:'absolute', top:3, left: editForm.shop_attivo ? 21 : 3, width:16, height:16, borderRadius:'50%', background:'white', transition:'left 0.2s' }}/>
                        </div>
                        <span style={{ fontSize:12, color: editForm.shop_attivo ? GREEN : MUTED }}>Shop Online Attivo</span>
                      </div>
                    </div>
                    <div style={{ display:'flex', gap:8 }}>
                      <button style={{ ...btnGoldStyle, padding:'8px 24px' }} onClick={handleSave} disabled={editSaving || !editForm.name.trim()}>
                        {editSaving ? 'Salvataggio…' : 'Salva'}
                      </button>
                      <button style={{ ...btnStyle(false), padding:'8px 20px' }} onClick={() => setEditForm(null)}>Annulla</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                    {selected.email      && <InfoField label="EMAIL"    value={selected.email}/>}
                    {selected.phone      && <InfoField label="TELEFONO" value={selected.phone}/>}
                    {selected.contact    && <InfoField label="REFERENTE" value={selected.contact}/>}
                    {selected.address    && <InfoField label="INDIRIZZO" value={selected.address}/>}
                    {selected.vat_number && <InfoField label="P.IVA"    value={selected.vat_number}/>}
                    {selected.fiscal_code && <InfoField label="CODICE FISCALE" value={selected.fiscal_code}/>}
                    {selected.city       && <InfoField label="CITTÀ"     value={selected.city}/>}
                    {selected.province   && <InfoField label="PROVINCIA" value={selected.province}/>}
                    {selected.country    && <InfoField label="PAESE"     value={selected.country}/>}
                    {!selected.email && !selected.phone && !selected.contact && !selected.vat_number && !selected.fiscal_code && (
                      <div style={{ gridColumn:'span 2', fontSize:12, color:MUTED, fontStyle:'italic' }}>
                        Nessun dato anagrafico — clicca Modifica per aggiungere
                      </div>
                    )}
                    <div style={{ gridColumn:'span 2', display:'flex', alignItems:'center', gap:12, paddingTop:4, borderTop:`1px solid ${BORDER}`, marginTop:4 }}>
                      <div onClick={() => onUpdateClient(selected.id, { shop_attivo: !selected.shop_attivo })}
                        style={{ width:40, height:22, borderRadius:11, position:'relative', cursor:'pointer', background: selected.shop_attivo ? GREEN : 'rgba(255,255,255,0.17)', transition:'background 0.2s', flexShrink:0 }}>
                        <div style={{ position:'absolute', top:3, left: selected.shop_attivo ? 21 : 3, width:16, height:16, borderRadius:'50%', background:'white', transition:'left 0.2s' }}/>
                      </div>
                      <span style={{ fontSize:12, color: selected.shop_attivo ? GREEN : MUTED }}>Shop Online Attivo</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Condizioni di pagamento: card con la propria modifica. Non e'
                  intuibile dover aprire tutta l'anagrafica per cambiare solo
                  queste, che sono la cosa che si ritocca piu' spesso. */}
              <div style={{ ...s.card, marginBottom:20 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:16, marginBottom:14 }}>
                  <div>
                    <div style={s.cardTitle}>Condizioni di Pagamento</div>
                    <div style={{ fontSize:11, color:MUTED, opacity:0.75, marginTop:4 }}>
                      Accordo commerciale concordato con il cliente: precompila le rate di un ordine nuovo.
                    </div>
                  </div>
                  {!termsForm && (
                    <button style={{ ...btnStyle(false), padding:'4px 14px', fontSize:11, flexShrink:0 }} onClick={openTermsEdit}>Modifica</button>
                  )}
                </div>

                {termsForm ? (
                  <div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:14 }}>
                      <div>
                        <label style={s.label}>Acconto all'ordine %</label>
                        <input type="number" min="0" max="100" style={inp} value={termsForm.payment_deposit_percent}
                          onChange={e => setTermsForm(f => ({ ...f, payment_deposit_percent:e.target.value }))} placeholder="es. 50"/>
                        <div style={{ fontSize:11, color:MUTED, marginTop:5, lineHeight:1.5 }}>
                          Quota richiesta alla conferma. Lascia vuoto se non chiedi acconto.
                        </div>
                      </div>
                      <div>
                        <label style={s.label}>Solo per ordini oltre €</label>
                        <input type="number" min="0" style={inp} value={termsForm.payment_deposit_min_amount}
                          onChange={e => setTermsForm(f => ({ ...f, payment_deposit_min_amount:e.target.value }))} placeholder="es. 300"/>
                        <div style={{ fontSize:11, color:MUTED, marginTop:5, lineHeight:1.5 }}>
                          Sotto questo importo l'acconto non si chiede: si incassa tutto in un'unica rata.
                        </div>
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
                        <div style={{ fontSize:11, color:MUTED, marginTop:5, lineHeight:1.5 }}>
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
                          <div style={{ fontSize:11, color:MUTED, marginTop:5, lineHeight:1.5 }}>
                            0 = subito. Es. 30 per un pagamento a trenta giorni.
                          </div>
                        </div>
                      )}
                    </div>

                    <div style={{ marginBottom:16 }}>
                      <label style={s.label}>Note</label>
                      <input style={inp} value={termsForm.payment_notes}
                        onChange={e => setTermsForm(f => ({ ...f, payment_notes:e.target.value }))} placeholder="Es. paga sempre a fine mese"/>
                    </div>

                    <div style={{ display:'flex', gap:8 }}>
                      <button style={{ ...btnGoldStyle, padding:'8px 24px' }} onClick={handleTermsSave} disabled={termsSaving}>
                        {termsSaving ? 'Salvataggio…' : 'Salva'}
                      </button>
                      <button style={{ ...btnStyle(false), padding:'8px 20px' }} onClick={() => setTermsForm(null)}>Annulla</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                    <InfoField label="ACCONTO" value={
                      selected.payment_deposit_percent != null
                        ? `${selected.payment_deposit_percent}%${selected.payment_deposit_min_amount ? ` · solo per ordini oltre € ${Number(selected.payment_deposit_min_amount).toLocaleString('it-IT')}` : ''}`
                        : 'nessun acconto'
                    }/>
                    <InfoField label="SALDO" value={
                      (() => {
                        const mode = selected.payment_balance_due_mode || 'consegna'
                        const gg = selected.payment_balance_offset_days
                        if (mode === 'fissa') return 'Data da concordare ogni volta'
                        const base = mode === 'ordine' ? "Alla conferma dell'ordine" : 'Alla consegna'
                        return gg ? `${base} + ${gg}gg` : base
                      })()
                    }/>
                    {selected.payment_notes && <div style={{ gridColumn:'span 2' }}><InfoField label="NOTE" value={selected.payment_notes}/></div>}
                  </div>
                )}
              </div>

              {/* Rating pagatore: calcolato dallo storico incassi */}
              <div style={{ ...s.card, marginBottom:20 }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:16, flexWrap:'wrap', marginBottom:14 }}>
                  <div style={s.cardTitle}>Rating Pagamenti</div>
                  <PayerBadge payer={selected.payer}/>
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:12, marginBottom:16 }}>
                  <div>
                    <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:4 }}>RITARDO TIPICO</div>
                    <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:20, color: selected.payer.typical === null ? MUTED : selected.payer.typical > 0 ? CLAY : GREEN }}>
                      {selected.payer.typical === null ? '—'
                        : selected.payer.typical === 0 ? '0 gg'
                        : selected.payer.typical < 0 ? `${selected.payer.typical} gg` : `+${selected.payer.typical} gg`}
                    </div>
                    <div style={{ fontSize:11, color:MUTED, letterSpacing:1, marginTop:3 }}>
                      {selected.payer.count > 0
                        ? `su ${selected.payer.count} ${selected.payer.count === 1 ? 'incasso' : 'incassi'}`
                        : `servono ${MIN_INCASSI_PER_GIUDIZIO} incassi`}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:4 }}>RITARDO PEGGIORE</div>
                    <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:20, color: selected.payer.worst > 0 ? CLAY : MUTED }}>
                      {selected.payer.worst === null ? '—' : selected.payer.worst > 0 ? `+${selected.payer.worst} gg` : '0 gg'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:4 }}>SCADUTO OGGI</div>
                    <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:20, color: selected.payer.hasOverdue ? '#ff8585' : MUTED }}>
                      {selected.payer.hasOverdue ? `€ ${selected.payer.openAmount.toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})}` : '—'}
                    </div>
                    {selected.payer.hasOverdue && (
                      <div style={{ fontSize:11, color:'#ff8585', letterSpacing:1, marginTop:3 }}>da {selected.payer.openDays}gg</div>
                    )}
                  </div>
                </div>

                {selected.payer.suspect > 0 && (
                  <div style={{ fontSize:11, color:CLAY_TEXT, letterSpacing:1, lineHeight:1.6, marginBottom:12 }}>
                    {selected.payer.suspect} {selected.payer.suspect === 1 ? 'rata ha' : 'rate hanno'} una scadenza
                    incoerente con la data dell'ordine — quasi sempre un anno digitato male:
                    {selected.payer.suspect === 1 ? ' resta fuori' : ' restano fuori'} dal calcolo finche' non
                    {selected.payer.suspect === 1 ? ' viene corretta' : ' vengono corrette'} dal pannello pagamenti.
                  </div>
                )}

                {selected.installmentOrders > 0 && (
                  <div style={{ fontSize:11, color:CLAY_TEXT, letterSpacing:1, lineHeight:1.6, marginBottom:12 }}>
                    Dilazione concessa su {selected.installmentOrders} {selected.installmentOrders === 1 ? 'ordine' : 'ordini'} su {selected.confirmed.length}:
                    la puntualita' qui sopra e' misurata sulle tranche concordate, non sul saldo pieno.
                  </div>
                )}

                {selected.payer.unverified > 0 && (
                  <div style={{ fontSize:11, color:MUTED, letterSpacing:1, lineHeight:1.6, marginBottom:16, opacity:0.8 }}>
                    {selected.payer.unverified} {selected.payer.unverified === 1 ? 'incasso e\' registrato' : 'incassi sono registrati'} ma
                    con la data di scadenza al posto di quella di pagamento, ereditata dall'archivio precedente:
                    {selected.payer.unverified === 1 ? ' non concorre' : ' non concorrono'} al profilo finche\' non si conosce il giorno reale.
                  </div>
                )}

              </div>

              {/* Revenue stats */}
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(140px, 1fr))', gap:12, marginBottom:20 }}>
                {[
                  { l:'Fatturato',     v: selected.total    > 0 ? `€ ${selected.total.toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})}` : '—', color:GOLD },
                  { l:'Istituzionale', v: selected.totalIst > 0 ? `€ ${selected.totalIst.toLocaleString('it-IT',{maximumFractionDigits:0})}` : '—', color:CREAM },
                  { l:'Soci / Shop',   v: selected.totalSoci > 0 ? `€ ${selected.totalSoci.toLocaleString('it-IT',{maximumFractionDigits:0})}` : '—', color:'#8fbcf0' },
                  { l:'Pezzi',         v: selected.pieces || 0, color:CREAM },
                  { l:'Campioni',      v: selected.sampleInv > 0 ? euro(selected.sampleInv) : '—', color: selected.sampleInv > 0 ? CLAY : MUTED },
                ].map(item => (
                  <div key={item.l} style={{ background:'rgba(255,255,255,0.05)', border:`1px solid ${BORDER}`, borderRadius:8, padding:'14px 16px' }}>
                    <div style={{ fontSize:11, letterSpacing:2, color:MUTED, marginBottom:6 }}>{item.l}</div>
                    <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:20, color:item.color }}>{item.v}</div>
                  </div>
                ))}
              </div>

              {/* Ordini da collegare */}
              {selected.unlinkable.length > 0 && (
                <div style={{ ...s.card, marginBottom:20, borderColor:'rgba(196,98,58,0.52)' }}>
                  <div style={{ ...s.cardTitle, color:CLAY_TEXT }}>
                    Ordini da Collegare ({selected.unlinkable.length})
                  </div>
                  <div style={{ fontSize:12, color:MUTED, marginBottom:12 }}>
                    Questi ordini hanno il nome corrispondente ma non sono ancora collegati via <code style={{color:GOLD}}>client_id</code>.
                  </div>
                  <table style={s.table}>
                    <thead>
                      <tr>{['Codice','Data','Stato','Totale',''].map(h => <th key={h} style={s.th}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {selected.unlinkable.map(o => {
                        const { total:tot } = paymentSummary(o)
                        return (
                          <tr key={o.id}>
                            <td style={{ ...s.td, fontSize:11, color:MUTED, letterSpacing:1 }}>{o.id}</td>
                            <td style={{ ...s.td, fontSize:12 }}>{o.date}</td>
                            <td style={s.td}><span style={badgeStyle(o.status)}>{o.status}</span></td>
                            <td style={{ ...s.td, fontFamily:"'Cormorant Garamond',serif", fontSize:16, color:GOLD }}>
                              {tot.toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})} €
                            </td>
                            <td style={s.td}>
                              <button
                                style={{ padding:'4px 14px', borderRadius:3, border:'none', cursor: linking ? 'wait' : 'pointer', fontSize:11, letterSpacing:1.5, background:'rgba(196,98,58,0.8)', color:CREAM }}
                                disabled={linking}
                                onClick={() => handleLinkOne(o.id)}>
                                {linking ? '…' : 'Collega'}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  {selected.unlinkable.length > 1 && (
                    <button
                      style={{ ...btnStyle(false), marginTop:12, fontSize:11, border:`1px solid ${CLAY}`, color:CLAY_TEXT }}
                      disabled={linking}
                      onClick={handleLinkAll}>
                      {linking ? 'Collegamento…' : `Collega tutti (${selected.unlinkable.length})`}
                    </button>
                  )}
                </div>
              )}

              {/* Attivo sul cliente: schede Production Sheet e progetti
                  Kit Builder collegati, con il link alla loro app. */}
              {selected.id && (
                <ClientWorkspace clientId={selected.id}
                  prospectIds={prospects.filter(p => p.client_id === selected.id).map(p => p.id)}
                  orders={selected.allOrders}/>
              )}

              {/* Campionature */}
              <div style={{ marginBottom:20 }}>
                <SampleTimeline
                  shipments={selected.samples}
                  onNew={onNewSample ? () => { const client = selected; closeModal(); onNewSample(shipmentFromClient(client)) } : undefined}
                  emptyText="Nessun campione inviato a questo cliente"/>
              </div>

              {/* Attività — lo storico pre-vendita registrato quando questo
                  club era ancora un prospect, se il collegamento esiste. */}
              {linkedActs.length > 0 && (
                <div style={{ marginBottom:20 }}>
                  {/* Compressa di default: lo storico pre-vendita può essere
                      lungo e qui serve solo come contesto. */}
                  <button onClick={() => setActsOpen(o => !o)}
                    style={{ display:'flex', alignItems:'center', gap:10, width:'100%', background:'none', border:'none', padding:0, cursor:'pointer', textAlign:'left', fontFamily:'inherit' }}>
                    <div style={{ ...s.cardTitle, marginBottom:0 }}>Attività</div>
                    <span style={{ fontSize:11, color:MUTED, letterSpacing:1 }}>{linkedActs.length}</span>
                    <span style={{ marginLeft:'auto', fontSize:11, color:GOLD, letterSpacing:1 }}>{actsOpen ? 'Comprimi ▴' : 'Mostra tutte ▾'}</span>
                  </button>
                  {!actsOpen && (
                    <div style={{ display:'flex', alignItems:'center', gap:7, marginTop:8, fontSize:11, color:MUTED, minWidth:0 }}>
                      <span style={{ color:GOLD, display:'inline-flex' }}><ActIcon type={linkedActs[0].type} size={12}/></span>
                      <span style={{ whiteSpace:'nowrap' }}>Ultima: {activityLabel(linkedActs[0])} · {fmtDay(actDay(linkedActs[0]))}</span>
                      {linkedActs[0].outcome && <OutcomeBadge outcome={linkedActs[0].outcome}/>}
                    </div>
                  )}
                  {actsOpen && (
                  <div style={{ display:'flex', flexDirection:'column', gap:8, marginTop:10 }}>
                    {linkedActs.map(act => (
                      <div key={act.id} style={{ padding:'10px 14px', background:'rgba(255,255,255,0.03)', borderRadius:6, borderLeft:'3px solid rgba(138,154,181,0.39)' }}>
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10 }}>
                          <span style={{ fontSize:11, color:GOLD, letterSpacing:1, display:'inline-flex', alignItems:'center', gap:7 }}>
                            <ActIcon type={act.type}/>{activityLabel(act)}
                            {act.outcome && <OutcomeBadge outcome={act.outcome}/>}
                          </span>
                          <span style={{ fontSize:11, color:MUTED }}>{fmtDay(actDay(act))}</span>
                        </div>
                        {act.content && <div style={{ fontSize:12, color:CREAM, marginTop:6, lineHeight:1.6 }}>{act.content}</div>}
                      </div>
                    ))}
                  </div>
                  )}
                </div>
              )}

              {/* Storico Commerciale — tutti gli ordini/preventivi collegati,
                  qualunque sia lo stato (attivo, perso, in standby, confermato),
                  in un'unica vista invece di due tabelle separate. */}
              {selected.allOrders.length > 0 && (
                <div style={{ marginBottom:20 }}>
                  <div style={s.cardTitle}>Storico Commerciale</div>
                  <CommercialHistory orders={selected.allOrders}
                    onOpen={onOpenOrder ? (o) => { closeModal(); onOpenOrder(o) } : (o) => { setEditOrder(o); setView('new'); closeModal() }}/>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* ── Nuovo cliente modal ───────────────────────────────────── */}
      {newForm && (
        <div style={{ position:'fixed', top:0, left:0, right:0, bottom:0, background:'rgba(0,0,0,0.7)', zIndex:500, display:'flex', alignItems:'center', justifyContent:'center', padding:'40px 20px' }}
          onClick={() => setNewForm(null)}>
          <div style={{ background:'#1e2d50', border:`1px solid ${BORDER}`, borderRadius:14, width:'100%', maxWidth:520, padding:32 }}
            onClick={e => e.stopPropagation()}>
            <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:22, color:CREAM, letterSpacing:2, marginBottom:20 }}>Nuovo Cliente</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:16 }}>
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
            <div style={{ display:'flex', gap:8 }}>
              <button style={{ ...btnGoldStyle, padding:'8px 24px' }} onClick={handleCreateNew} disabled={newSaving || !newForm.name.trim()}>
                {newSaving ? 'Salvataggio…' : 'Crea Cliente'}
              </button>
              <button style={{ ...btnStyle(false), padding:'8px 20px' }} onClick={() => setNewForm(null)}>Annulla</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
