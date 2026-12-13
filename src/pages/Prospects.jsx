import { askConfirm } from '../components/ConfirmDialog.jsx'
import PageHeader from '../components/PageHeader.jsx'
import { useState, useEffect } from 'react'
import { MUTED, CREAM, FAINT, LINE, LINE_SOFT, LINE_STRONG, CHIP_BORDER, RAISED, SURFACE, ROW_HOVER, OVERLAY, BRASS, STEEL, ALERT, SUCCESS, SANS, SERIF, NUMS } from '../tokens.js'
import { s, btnStyle, chipStyle } from '../tokens.js'
import StatCard from '../components/StatCard.jsx'
import RowMenu from '../components/RowMenu.jsx'
import ProspectActivities, { ActivitySummary } from '../components/ProspectActivities.jsx'
import { fmtDay } from '../lib/activities.js'
import SampleTimeline from '../components/SampleTimeline.jsx'
import CommercialHistory from '../components/CommercialHistory.jsx'
import WebRequests from '../components/WebRequests.jsx'
import { shipmentFromProspect } from '../components/SampleModal.jsx'
import { STANDBY_REASONS, sendToProspectFinder, sendResultMessage } from '../lib/prospectFinder.js'
import { ChannelOptions, channelLabel } from '../utils/channels.jsx'
import { formatEuro } from '../utils/helpers.js'

// ─── Config ──────────────────────────────────────────────────────
// Pallino dello stage (DESIGN §5): stessa grammatica dei chip di stato
// degli ordini. I valori salvati non cambiano, solo l'etichetta.
const STAGE_DOT = { contatto: FAINT, sample: STEEL, negoziazione: BRASS, won: SUCCESS, lost: ALERT }
const STAGE_LABEL = { contatto: 'Contatto', sample: 'Sample', negoziazione: 'Negoziazione', won: 'Won', lost: 'Lost' }
const STAGES = ['contatto','sample','negoziazione','won','lost']

const CONTACT_TYPES   = ['cliente','ambassador','segnalatore']
// Etichette mostrate in UI (il valore 'segnalatore' resta invariato nel database)
const CT_LABELS       = { cliente:'cliente', ambassador:'ambassador', segnalatore:'referral' }
const CT_TITLE        = { cliente:'Club', ambassador:'Ambassador', segnalatore:'Referral' }
const LANGUAGES       = ['it','de','es','en']
const EMPTY_PROSPECT = () => ({
  name:'', category:'', city:'', province:'', country:'', channel_origin:'',
  stage:'contatto', deal_value_est:'', contact_name:'', contact_email:'',
  contact_phone:'', language:'', notes:'',
  contact_type:'cliente', referred_by:'', vincolo_altro_brand:false,
  relazione_pregressa:'',
})

const eur0 = (n) => formatEuro(n, 0)
const neutralChip = {
  display:'inline-flex', alignItems:'center', height:24, padding:'0 10px', borderRadius:12,
  fontSize:12, fontWeight:500, color:CREAM, border:`1px solid ${CHIP_BORDER}`,
  whiteSpace:'nowrap', fontFamily:SANS, lineHeight:1,
}
const dotChip = (dot) => ({ ...chipStyle(dot), height:24, fontSize:12 })

// ─── Sub-components ───────────────────────────────────────────────
function StageBadge({ stage }) {
  return <span style={dotChip(STAGE_DOT[stage] || FAINT)}>{STAGE_LABEL[stage] || stage}</span>
}

// Badge sintetico sullo stato del preventivo più rilevante collegato al
// club (attivo > standby > perso), visibile direttamente nella riga senza
// dover aprire il dettaglio.
function QuoteStatusBadge({ orders }) {
  const active  = orders.find(o => o.status === 'PREVENTIVO' && !o.lost && !o.standby)
  const standby = orders.find(o => o.standby && !o.lost)
  const lost    = orders.find(o => o.lost)
  const cfg = active  ? { label:'Preventivo attivo',    dot:BRASS }
    :        standby ? { label:'Preventivo in standby', dot:FAINT }
    :        lost    ? { label:'Preventivo perso',      dot:ALERT }
    :        null
  if (!cfg) return null
  return <span style={dotChip(cfg.dot)}>{cfg.label}</span>
}

function CTChip({ ct }) {
  return <span style={neutralChip}>{CT_LABELS[ct] || ct}</span>
}

function InfoRow({ label, value }) {
  return (
    <div style={{ minWidth:0 }}>
      <div style={{ fontSize:12.5, color:FAINT, marginBottom:4 }}>{label}</div>
      <div style={{ fontSize:14, color:CREAM, overflowWrap:'anywhere' }}>{value}</div>
    </div>
  )
}

// Sezione della scheda: titolo maiuscolo piccolo e filo sopra, niente
// card annidate (DESIGN §7).
function Section({ title, count, action, first, children }) {
  return (
    <section style={{ paddingTop: first ? 0 : 28, borderTop: first ? 'none' : `1px solid ${LINE}` }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:16, marginBottom:16 }}>
        <div style={{ fontSize:12, letterSpacing:'0.1em', color:FAINT, textTransform:'uppercase' }}>
          {title}{count != null && <span style={{ marginLeft:8, fontVariantNumeric:NUMS }}>{count}</span>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

const inp = { ...s.input }
const smallBtn = { ...btnStyle(false), minHeight:32, padding:'0 14px' }
const note = { fontSize:13, color:MUTED, lineHeight:1.6 }
const segStyle = (active) => ({ height:32, padding:'0 14px', borderRadius:7, border:0, cursor:'pointer', fontFamily:SANS, fontSize:13, fontWeight:500, background:active?RAISED:'transparent', color:active?CREAM:MUTED, whiteSpace:'nowrap', display:'inline-flex', alignItems:'center', gap:7 })
const Dot = ({ c }) => <span style={{ width:6, height:6, borderRadius:'50%', background:c, flexShrink:0 }}/>
const rowHover = {
  onMouseEnter: e => { e.currentTarget.style.background = ROW_HOVER },
  onMouseLeave: e => { e.currentTarget.style.background = 'transparent' },
}

// ─── Prospect form (create / edit) ───────────────────────────────
function ProspectForm({ form, setForm, prospects, onSave, onCancel, saving, title }) {
  const others = prospects.filter(p => p.id !== form.id)
  return (
    <div style={{ display:'flex', flexDirection:'column', maxHeight:'calc(100vh - 64px)' }}>
      <div style={{ padding:'24px 28px 0', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div style={{ fontFamily:SERIF, fontSize:28, fontWeight:500, color:CREAM }}>{title}</div>
        <button aria-label="Chiudi" onClick={onCancel} style={{ background:'none', border:'none', color:MUTED, fontSize:24, cursor:'pointer', lineHeight:1 }}>×</button>
      </div>
      <div style={{ padding:'20px 28px 24px', overflowY:'auto' }}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>

          <div style={{ gridColumn:'span 2' }}>
            <label style={s.label}>Nome / Ragione Sociale *</label>
            <input style={inp} value={form.name} autoFocus onChange={e => setForm(f => ({ ...f, name:e.target.value }))}/>
          </div>

          <div>
            <label style={s.label}>Tipo Contatto</label>
            <select style={{ ...inp, cursor:'pointer' }} value={form.contact_type} onChange={e => setForm(f => ({ ...f, contact_type:e.target.value }))}>
              {CONTACT_TYPES.map(ct => <option key={ct} value={ct}>{CT_LABELS[ct] || ct}</option>)}
            </select>
          </div>
          <div>
            <label style={s.label}>Stage</label>
            <select style={{ ...inp, cursor:'pointer' }} value={form.stage} onChange={e => setForm(f => ({ ...f, stage:e.target.value }))}>
              {STAGES.map(st => <option key={st} value={st}>{st}</option>)}
            </select>
          </div>

          <div>
            <label style={s.label}>Canale Origine</label>
            <select style={{ ...inp, cursor:'pointer' }} value={form.channel_origin} onChange={e => setForm(f => ({ ...f, channel_origin:e.target.value }))}>
              <option value="">— nessuno —</option>
              <ChannelOptions/>
            </select>
          </div>
          <div>
            <label style={s.label}>Lingua</label>
            <select style={{ ...inp, cursor:'pointer' }} value={form.language} onChange={e => setForm(f => ({ ...f, language:e.target.value }))}>
              <option value="">—</option>
              {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>

          <div>
            <label style={s.label}>Referente</label>
            <input style={inp} value={form.contact_name} onChange={e => setForm(f => ({ ...f, contact_name:e.target.value }))}/>
          </div>
          <div>
            <label style={s.label}>Email</label>
            <input style={inp} type="email" value={form.contact_email} onChange={e => setForm(f => ({ ...f, contact_email:e.target.value }))}/>
          </div>
          <div>
            <label style={s.label}>Telefono</label>
            <input style={inp} value={form.contact_phone} onChange={e => setForm(f => ({ ...f, contact_phone:e.target.value }))}/>
          </div>
          <div>
            <label style={s.label}>Valore Stimato (€)</label>
            <input style={inp} type="number" placeholder="es. 2500" value={form.deal_value_est} onChange={e => setForm(f => ({ ...f, deal_value_est:e.target.value }))}/>
          </div>

          <div>
            <label style={s.label}>Città</label>
            <input style={inp} value={form.city||''} onChange={e => setForm(f => ({ ...f, city:e.target.value }))}/>
          </div>
          <div>
            <label style={s.label}>Provincia</label>
            <input style={inp} value={form.province} onChange={e => setForm(f => ({ ...f, province:e.target.value }))} placeholder="es. MI"/>
          </div>
          <div>
            <label style={s.label}>Paese</label>
            <input style={inp} value={form.country} onChange={e => setForm(f => ({ ...f, country:e.target.value }))}/>
          </div>

          <div>
            <label style={s.label}>Categoria</label>
            <input style={inp} value={form.category} placeholder="es. circolo, scuola…" onChange={e => setForm(f => ({ ...f, category:e.target.value }))}/>
          </div>

          <div style={{ gridColumn:'span 2' }}>
            <label style={s.label}>Segnalato da</label>
            <select style={{ ...inp, cursor:'pointer' }} value={form.referred_by} onChange={e => setForm(f => ({ ...f, referred_by:e.target.value }))}>
              <option value="">— nessuno —</option>
              {others.map(p => <option key={p.id} value={p.id}>{p.name} ({CT_LABELS[p.contact_type] || p.contact_type})</option>)}
            </select>
          </div>

          <div style={{ gridColumn:'span 2', display:'flex', alignItems:'center', gap:10 }}>
            <input type="checkbox" id="vincolo" checked={form.vincolo_altro_brand} onChange={e => setForm(f => ({ ...f, vincolo_altro_brand:e.target.checked }))} style={{ cursor:'pointer', width:16, height:16, accentColor:BRASS }}/>
            <label htmlFor="vincolo" style={{ fontSize:13, color:CREAM, cursor:'pointer' }}>Vincolo con altro brand</label>
          </div>

          <div style={{ gridColumn:'span 2' }}>
            <label style={s.label}>Relazione Pregressa</label>
            <textarea style={{ ...inp, minHeight:64, resize:'vertical' }} value={form.relazione_pregressa} onChange={e => setForm(f => ({ ...f, relazione_pregressa:e.target.value }))}/>
          </div>

          <div style={{ gridColumn:'span 2' }}>
            <label style={s.label}>Note</label>
            <textarea style={{ ...inp, minHeight:80, resize:'vertical' }} value={form.notes} onChange={e => setForm(f => ({ ...f, notes:e.target.value }))}/>
          </div>
        </div>

        <div style={{ display:'flex', gap:8, marginTop:22, justifyContent:'flex-end' }}>
          <button style={btnStyle(false)} onClick={onCancel}>Annulla</button>
          <button style={btnStyle(true)} onClick={onSave} disabled={saving || !form.name.trim()}>
            {saving ? 'Salvataggio…' : 'Salva'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Prospects({ prospects, orders = [], onOpenOrder, onUpsert, onAddActivity, onSaveActivity, onDeleteActivity, onDelete, onSetHibernated, onNewQuote, shipments = [], onNewSample, selectedId, setSelectedId }) {
  const [tab,         setTab]         = useState('club')
  const [search,      setSearch]      = useState('')
  const [filterCT,    setFilterCT]    = useState('all')
  const [filterStage, setFilterStage] = useState('all')
  const [editForm,    setEditForm]    = useState(null)
  const [saving,      setSaving]      = useState(false)
  const [newForm,     setNewForm]     = useState(null)
  const [deleting,    setDeleting]    = useState(false)
  const [hibForm,     setHibForm]     = useState(null)  // null | { motivo }
  const [hibSending,  setHibSending]  = useState(false)
  const [hibResult,   setHibResult]   = useState(null)  // null | { ok, message }

  // Passando da un prospect all'altro (es. dai "Club Segnalati") lo
  // stato di invio non deve restare appeso a quello precedente.
  useEffect(() => { setHibForm(null); setHibResult(null) }, [selectedId])

  const isRete   = tab === 'rete'
  const today    = new Date().toISOString().slice(0,10)
  const selected = selectedId ? prospects.find(p => p.id === selectedId) : null

  const clubs = prospects.filter(p => p.contact_type === 'cliente')
  const rete  = prospects.filter(p => p.contact_type !== 'cliente')

  const referredBy   = (id) => prospects.filter(x => x.referred_by === id)
  const samplesOf    = (id) => shipments.filter(sh => sh.prospect_id === id || (selected?.client_id && sh.client_id === selected.client_id))
  const ordersOf     = (p)  => p.client_id ? orders.filter(o => o.clientId === p.client_id) : []
  const rewardsOf    = (p, type) => (p.prospect_activities || []).filter(a => a.reward_type === type).reduce((s,a) => s + (parseFloat(a.reward_value)||0), 0)
  const rewardsTotal = (p)  => rewardsOf(p,'provvigione') + rewardsOf(p,'prodotto')

  // I club ibernati (passati a Prospect Finder) restano nel database ma
  // fuori dalla pipeline attiva: si vedono solo scegliendo il filtro
  // "ibernati", che sostituisce il filtro per stage.
  const hibernatedCount = clubs.filter(p => p.hibernated_at).length
  const activeClubs     = clubs.filter(p => !p.hibernated_at)

  const filtered = (isRete ? rete : clubs).filter(p => {
    const q = search.toLowerCase()
    if (q && !p.name.toLowerCase().includes(q) && !(p.contact_email||'').toLowerCase().includes(q)) return false
    if (!isRete) {
      if (filterStage === 'ibernati') { if (!p.hibernated_at) return false }
      else if (p.hibernated_at) return false
      if (filterStage !== 'all' && filterStage !== 'ibernati' && p.stage !== filterStage) return false
    }
    if (isRete  && filterCT    !== 'all' && p.contact_type !== filterCT)    return false
    return true
  })

  const pipeline     = clubs.filter(p => !p.hibernated_at && !['won','lost'].includes(p.stage)).reduce((s,p) => s + (parseFloat(p.deal_value_est)||0), 0)
  const overdueCount = clubs.filter(p => !p.hibernated_at && p.next_action_date && p.next_action_date <= today && !['won','lost'].includes(p.stage)).length
  const totalReferrals = rete.reduce((s,m) => s + referredBy(m.id).length, 0)
  const totalProvv     = rete.reduce((s,m) => s + rewardsOf(m,'provvigione'), 0)
  const totalProd      = rete.reduce((s,m) => s + rewardsOf(m,'prodotto'), 0)
  const totalRewards   = totalProvv + totalProd
  const reteOverdue    = rete.filter(p => p.next_action_date && p.next_action_date <= today).length

  const closeModal = () => {
    setSelectedId(null); setEditForm(null)
    setHibForm(null); setHibResult(null)
  }

  // Riporta in pipeline un club ibernato. Tocca solo Order App: la scheda
  // resta su Prospect Finder, che la aggiornerà al prossimo contatto.
  const handleReactivate = async () => {
    if (!selected || hibSending) return
    setHibSending(true)
    setHibResult(null)
    const ok = await onSetHibernated(selected.id, false)
    setHibResult(ok
      ? { ok: true,  message: 'Riportato in pipeline.' }
      : { ok: false, message: 'Riattivazione fallita, riprova.' })
    setHibSending(false)
  }

  const handleSendToProspectFinder = async () => {
    if (!selected || !hibForm) return
    setHibSending(true)
    setHibResult(null)
    try {
      const data = await sendToProspectFinder(selected, hibForm.motivo)
      // Da qui in poi il club lo gestisce Prospect Finder: lo tolgo dalla
      // pipeline attiva senza cancellarlo, resta sotto il filtro "ibernati".
      await onSetHibernated(selected.id, true)
      setHibResult({ ok: true, message: sendResultMessage(data) })
      setHibForm(null)
    } catch (err) {
      setHibResult({ ok: false, message: err.message || 'Invio fallito, riprova.' })
    }
    setHibSending(false)
  }

  const handleSaveEdit = async () => {
    if (!editForm?.name?.trim()) return
    setSaving(true)
    await onUpsert(editForm)
    setEditForm(null)
    setSaving(false)
  }

  const handleCreate = async () => {
    if (!newForm?.name?.trim()) return
    setSaving(true)
    await onUpsert(newForm)
    setNewForm(null)
    setSaving(false)
  }

  const handleStageClick = async (stage) => {
    if (!selected) return
    const { prospect_activities, ...rest } = selected
    await onUpsert({ ...rest, stage })
  }

  const handleDelete = async (p) => {
    if (!(await askConfirm({ title: `Eliminare «${p.name}»?`, body: ['L\'operazione non è reversibile.'], confirmLabel: 'Elimina', tone: 'danger' }))) return
    setDeleting(true)
    const ok = await onDelete(p.id)
    setDeleting(false)
    if (ok && selectedId === p.id) closeModal()
  }

  const th = { ...s.th, padding:'16px 12px', whiteSpace:'nowrap' }
  const td = { padding:'16px 12px', borderBottom:`1px solid ${LINE_SOFT}`, verticalAlign:'middle', fontVariantNumeric:NUMS }
  const switchTab = (k) => { setTab(k); setFilterStage('all'); setFilterCT('all') }
  const isClub = selected?.contact_type === 'cliente'
  const openEdit = () => setEditForm({ id:selected.id, ...selected, prospect_activities:undefined, deal_value_est: selected.deal_value_est||'', referred_by: selected.referred_by||'' })
  const newSample = onNewSample && selected ? () => { const p = selected; closeModal(); onNewSample(shipmentFromProspect(p)) } : undefined

  return (
    <div>
      {!selected && (
      <>
      <PageHeader label="Pipeline commerciale e segnalatori" title="Prospects"
        actions={<button style={btnStyle(false)}
          onClick={() => setNewForm({ ...EMPTY_PROSPECT(), contact_type: isRete ? 'segnalatore' : 'cliente' })}>
          {isRete ? '+ Nuovo Contatto' : '+ Nuovo Club'}
        </button>}/>

      <WebRequests prospects={prospects} onUpsert={onUpsert} onAddActivity={onAddActivity}
        onOpenProspect={id => { setTab('club'); setSelectedId(id) }}/>

      {/* Schede sottili con sottolineatura, come l'editor ordine */}
      <nav aria-label="Vista prospect" style={{ display:'flex', gap:28, borderBottom:`1px solid ${LINE}`, marginBottom:28, overflowX:'auto' }}>
        {[{ k:'club', label:'Pipeline Club', n:activeClubs.length }, { k:'rete', label:'Ambassador / Referral', n:rete.length }].map(t => (
          <button key={t.k} onClick={() => switchTab(t.k)} aria-current={tab===t.k ? 'page' : undefined}
            style={{ padding:'0 0 14px', background:'none', border:0, borderBottom:`2px solid ${tab===t.k ? CREAM : 'transparent'}`, marginBottom:-1, color: tab===t.k ? CREAM : MUTED, fontFamily:SANS, fontSize:14, cursor:'pointer', whiteSpace:'nowrap' }}>
            {t.label} <span style={{ color:FAINT, fontVariantNumeric:NUMS }}>{t.n}</span>
          </button>
        ))}
      </nav>

      {/* ── Fascia KPI ── */}
      <section style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(200px, 1fr))', border:`1px solid ${LINE}`, borderRadius:14, background:SURFACE, overflow:'hidden', marginBottom:28 }}>
        {isRete ? (<>
          <StatCard bare divider label="Contatti"       value={rete.length} sub="Ambassador e referral"/>
          <StatCard bare divider label="Segnalazioni"   value={totalReferrals} sub="Club presentati"/>
          <StatCard bare divider label="Riconoscimenti" value={totalRewards > 0 ? eur0(totalRewards) : '—'}
            sub={totalRewards > 0
              ? [totalProvv > 0 && `${eur0(totalProvv)} provvigioni`, totalProd > 0 && `${eur0(totalProd)} prodotto`].filter(Boolean).join(' · ')
              : 'Provvigioni e prodotto'}/>
          <StatCard bare label="Azioni scadute" value={reteOverdue} sub="Da completare"/>
        </>) : (<>
          <StatCard bare divider label="Club"          value={activeClubs.length} sub={hibernatedCount ? `+${hibernatedCount} ibernati` : 'In pipeline'}/>
          <StatCard bare divider label="Won"           value={activeClubs.filter(p => p.stage==='won').length} sub="Convertiti"/>
          <StatCard bare divider label="Pipeline est." value={pipeline > 0 ? eur0(pipeline) : '—'} sub="Valore stimato aperto"/>
          <StatCard bare label="Azioni scadute" value={overdueCount} sub="Da completare"/>
        </>)}
      </section>

      {/* ── Segmento filtri + ricerca ── */}
      <div style={{ display:'flex', flexWrap:'wrap', gap:12, alignItems:'center', justifyContent:'space-between', marginBottom:16 }}>
        <div role="tablist" aria-label={isRete ? 'Tipo contatto' : 'Stage'} style={{ display:'flex', flexWrap:'wrap', gap:4, padding:4, borderRadius:10, background:SURFACE, border:`1px solid ${LINE}` }}>
          {isRete
            ? ['all','ambassador','segnalatore'].map(ct => (
                <button key={ct} role="tab" aria-selected={filterCT===ct} onClick={() => setFilterCT(ct)} style={segStyle(filterCT===ct)}>
                  {ct === 'all' ? 'Tutti' : CT_TITLE[ct]}
                </button>
              ))
            : ['all',...STAGES,...(hibernatedCount ? ['ibernati'] : [])].map(st => (
                <button key={st} role="tab" aria-selected={filterStage===st} onClick={() => setFilterStage(st)} style={segStyle(filterStage===st)}>
                  {STAGE_DOT[st] && <Dot c={STAGE_DOT[st]}/>}
                  {st === 'all' ? 'Tutti' : st === 'ibernati' ? <>Ibernati <span style={{ color:FAINT, fontVariantNumeric:NUMS }}>{hibernatedCount}</span></> : STAGE_LABEL[st]}
                </button>
              ))}
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:14, flex:'1 1 240px', minWidth:0, justifyContent:'flex-end' }}>
          <span style={{ fontSize:12.5, color:FAINT, whiteSpace:'nowrap', fontVariantNumeric:NUMS }}>{filtered.length} risultati</span>
          <label className="du-field" style={{ flex:'0 1 300px', minWidth:160, display:'flex', alignItems:'center', gap:10, height:40, padding:'0 14px', boxSizing:'border-box', borderRadius:10, background:s.input.background, border:`1px solid ${LINE}`, color:FAINT }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{ flexShrink:0 }}><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
            <input className="du-bare" aria-label="Cerca prospect" placeholder="Cerca per nome o email…" value={search} onChange={e => setSearch(e.target.value)}
              style={{ flex:1, minWidth:0, background:'none', border:0, outline:0, color:CREAM, font:'inherit', fontSize:13, padding:0 }}/>
          </label>
        </div>
      </div>

      {/* ── Tabella ── */}
      {filtered.length === 0 ? (
        <div style={{ textAlign:'center', padding:'60px 0', color:MUTED }}>
          <div style={{ fontFamily:SERIF, fontSize:24, color:CREAM }}>
            {(isRete ? rete : clubs).length === 0
              ? (isRete ? 'Nessun contatto ancora' : 'Nessun club in pipeline')
              : 'Nessun risultato per i filtri attivi'}
          </div>
        </div>
      ) : (
        <div style={{ overflowX:'auto', border:`1px solid ${LINE}`, borderRadius:14, background:SURFACE }}>
          <table style={{ ...s.table, tableLayout:'fixed', minWidth:860 }}>
            <colgroup>
              <col style={{ width:'30%' }}/>
              <col style={{ width:isRete ? 130 : 190 }}/>
              <col/>
              <col style={{ width:isRete ? 190 : 120 }}/>
              <col style={{ width:56 }}/>
            </colgroup>
            <thead>
              <tr>
                <th style={{ ...th, paddingLeft:20 }}>{isRete ? 'Contatto' : 'Club'}</th>
                <th style={th}>{isRete ? 'Tipo' : 'Stage'}</th>
                <th style={th}>Attività</th>
                <th style={{ ...th, textAlign:'right' }}>{isRete ? 'Segnalazioni' : 'Valore est.'}</th>
                <th style={th}/>
              </tr>
            </thead>
            <tbody>
              {filtered.map(p => {
                const zona    = [p.city, p.province, p.country].filter(Boolean).join(', ')
                const sub     = [p.contact_name, channelLabel(p.channel_origin), zona].filter(Boolean).join(' · ')
                const nRef     = isRete ? referredBy(p.id).length : 0
                const rewProvv = isRete ? rewardsOf(p,'provvigione') : 0
                const rewProd  = isRete ? rewardsOf(p,'prodotto') : 0
                return (
                  <tr key={p.id} onClick={() => setSelectedId(p.id)} style={{ cursor:'pointer', transition:'background 0.15s' }} {...rowHover}>
                    <td style={{ ...td, paddingLeft:20 }}>
                      <div style={{ fontSize:15, fontWeight:500, color:CREAM, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{p.name}</div>
                      {sub && <div style={{ fontSize:12.5, color:FAINT, marginTop:3, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{sub}</div>}
                    </td>
                    <td style={td}>
                      <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                        {isRete ? <CTChip ct={p.contact_type}/> : <StageBadge stage={p.stage}/>}
                        {!isRete && <QuoteStatusBadge orders={ordersOf(p)}/>}
                        {p.hibernated_at && <span style={{ ...neutralChip, color:FAINT }}>ibernato</span>}
                      </div>
                    </td>
                    <td style={{ ...td, minWidth:0 }}>
                      {/* Ultima attività ed eventuale prossimo passo con scadenza */}
                      <div style={{ marginTop:-7 }}><ActivitySummary prospect={p}/></div>
                    </td>
                    <td style={{ ...td, textAlign:'right', whiteSpace:'nowrap' }}>
                      {isRete ? (<>
                        <div style={{ fontSize:14, fontWeight:500, color: nRef > 0 ? CREAM : FAINT }}>{nRef}</div>
                        {/* Riconoscimenti — solo se presenti, distinti per tipo */}
                        {(rewProvv > 0 || rewProd > 0) && (
                          <div style={{ fontSize:12.5, color:FAINT, marginTop:3 }}>
                            {[rewProvv > 0 && `${eur0(rewProvv)} provv.`, rewProd > 0 && `${eur0(rewProd)} prodotto`].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </>) : (
                        <span style={{ fontSize:14, fontWeight:500, color: p.deal_value_est ? CREAM : FAINT }}>
                          {p.deal_value_est ? eur0(parseFloat(p.deal_value_est)) : '—'}
                        </span>
                      )}
                    </td>
                    <td style={{ ...td, textAlign:'center' }} onClick={e => e.stopPropagation()}>
                      <div style={{ display:'inline-block' }}>
                        <RowMenu label={`Azioni ${p.name}`} items={[
                          { label:'Apri', onClick:() => setSelectedId(p.id) },
                          { section:' ' },
                          { label:'Elimina…', danger:true, disabled:deleting, onClick:() => handleDelete(p) },
                        ]}/>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      </>
      )}

      {/* ── Scheda prospect a pagina intera ── */}
      {selected && (
        <div style={{ display:'flex', flexDirection:'column', gap:28 }}>
          {/* Barra azioni */}
          <div style={{ display:'flex', flexWrap:'wrap', gap:12, alignItems:'center', justifyContent:'space-between' }}>
            <button onClick={closeModal} style={{ background:'none', border:0, padding:0, cursor:'pointer', fontFamily:SANS, fontSize:13, color:MUTED }}>← Prospect</button>
            <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
              {newSample && <button style={btnStyle(false)} onClick={newSample}>+ Campioni</button>}
              <button style={btnStyle(false)} onClick={openEdit}>Modifica</button>
              <RowMenu size={40} label="Altre azioni" items={[
                { label: deleting ? 'Eliminazione…' : 'Elimina…', danger:true, disabled:deleting, onClick:() => handleDelete(selected) },
              ]}/>
              {isClub && onNewQuote && (
                <button style={btnStyle(true)} onClick={() => { onNewQuote(selected); closeModal() }}>+ Preventivo</button>
              )}
            </div>
          </div>

          {/* Testata, come l'editor ordine */}
          <header style={{ display:'flex', flexWrap:'wrap', alignItems:'flex-end', justifyContent:'space-between', gap:20, paddingBottom:24, borderBottom:`1px solid ${LINE}` }}>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:12, letterSpacing:'0.12em', color:FAINT }}>
                {(isClub ? 'PROSPECT' : CT_TITLE[selected.contact_type]?.toUpperCase() || 'CONTATTO')}{selected.channel_origin ? ` · ${channelLabel(selected.channel_origin).toUpperCase()}` : ''}
              </div>
              <h1 style={{ margin:'6px 0 10px', fontFamily:SERIF, fontWeight:500, fontSize:48, lineHeight:1.05, color:CREAM }}>{selected.name}</h1>
              <div style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:8, fontSize:13, color:MUTED }}>
                {isClub && <StageBadge stage={selected.stage}/>}
                <CTChip ct={selected.contact_type}/>
                {selected.hibernated_at && <span style={{ ...neutralChip, color:FAINT }}>ibernato</span>}
                {selected.vincolo_altro_brand && <span style={dotChip(ALERT)}>Vincolo brand</span>}
                {(selected.contact_name || selected.city) && <span style={{ marginLeft:4 }}>{[selected.contact_name, selected.city].filter(Boolean).join(' · ')}</span>}
              </div>
            </div>
            <div style={{ display:'flex', gap:36 }}>
              {isClub ? (
                <div><div style={{ fontSize:12, letterSpacing:'0.1em', color:FAINT }}>VALORE EST.</div><div style={{ fontFamily:SERIF, fontSize:36, color:CREAM, fontVariantNumeric:NUMS, whiteSpace:'nowrap' }}>{selected.deal_value_est ? eur0(parseFloat(selected.deal_value_est)) : '—'}</div></div>
              ) : (
                <div><div style={{ fontSize:12, letterSpacing:'0.1em', color:FAINT }}>SEGNALAZIONI</div><div style={{ fontFamily:SERIF, fontSize:36, color:CREAM, fontVariantNumeric:NUMS }}>{referredBy(selected.id).length}</div></div>
              )}
              {selected.next_action_date && (
                <div><div style={{ fontSize:12, letterSpacing:'0.1em', color:FAINT }}>PROSSIMA AZIONE</div><div style={{ fontFamily:SERIF, fontSize:36, color: selected.next_action_date <= today ? ALERT : CREAM, fontVariantNumeric:NUMS, whiteSpace:'nowrap' }}>{fmtDay(selected.next_action_date)}</div></div>
              )}
            </div>
          </header>

          <div style={{ display:'flex', flexWrap:'wrap', gap:32, alignItems:'flex-start' }}>
            {/* ── Sinistra: dati del contatto ── */}
            <div style={{ flex:'999 1 460px', minWidth:0, display:'flex', flexDirection:'column', gap:28 }}>
              {/* Stage selector — solo per i club */}
              {isClub && (
                <Section first title="Avanza stage">
                  <div role="radiogroup" aria-label="Stage" style={{ display:'inline-flex', flexWrap:'wrap', gap:4, padding:4, borderRadius:10, background:SURFACE, border:`1px solid ${LINE}` }}>
                    {STAGES.map(st => (
                      <button key={st} role="radio" aria-checked={selected.stage === st} onClick={() => handleStageClick(st)} style={segStyle(selected.stage === st)}>
                        <Dot c={STAGE_DOT[st]}/>{STAGE_LABEL[st]}
                      </button>
                    ))}
                  </div>
                </Section>
              )}

              {/* Club segnalati — solo per la rete */}
              {!isClub && (
                <Section first title="Club segnalati" count={referredBy(selected.id).length}>
                  {referredBy(selected.id).length === 0 ? (
                    <div style={{ ...note, color:FAINT }}>Nessuna segnalazione ancora</div>
                  ) : (
                    <div style={{ borderTop:`1px solid ${LINE}` }}>
                      {referredBy(selected.id).map(c => (
                        <div key={c.id} role="button" tabIndex={0} onClick={() => setSelectedId(c.id)} onKeyDown={e => { if (e.key === 'Enter') setSelectedId(c.id) }} {...rowHover}
                          style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, padding:'14px 4px', borderBottom:`1px solid ${LINE_SOFT}`, cursor:'pointer' }}>
                          <span style={{ fontSize:15, fontWeight:500, color:CREAM, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{c.name}</span>
                          <StageBadge stage={c.stage}/>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
              )}

              {/* Contatto */}
              <Section title="Contatto">
                <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(180px, 1fr))', gap:'18px 24px' }}>
                  {selected.contact_name  && <InfoRow label="Referente" value={selected.contact_name}/>}
                  {selected.contact_email && <InfoRow label="Email"     value={selected.contact_email}/>}
                  {selected.contact_phone && <InfoRow label="Telefono"  value={selected.contact_phone}/>}
                  {selected.language      && <InfoRow label="Lingua"    value={selected.language}/>}
                  {selected.city     && <InfoRow label="Città"     value={selected.city}/>}
                  {selected.province && <InfoRow label="Provincia" value={selected.province}/>}
                  {selected.country  && <InfoRow label="Paese"     value={selected.country}/>}
                  {selected.deal_value_est && <InfoRow label="Valore est." value={formatEuro(parseFloat(selected.deal_value_est))}/>}
                  {selected.next_action_date && (
                    <InfoRow label="Prossima azione"
                      value={<span style={{ color: selected.next_action_date <= today ? ALERT : CREAM }}>{fmtDay(selected.next_action_date)}</span>}/>
                  )}
                </div>
              </Section>

              {/* Relazione */}
              {(selected.referred_by || selected.relazione_pregressa || selected.vincolo_altro_brand) && (
                <Section title="Relazione">
                  <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                    {selected.referred_by && (
                      <InfoRow label="Segnalato da" value={prospects.find(p => p.id === selected.referred_by)?.name || '—'}/>
                    )}
                    {selected.vincolo_altro_brand && (
                      <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:ALERT }}><Dot c={ALERT}/>Vincolo con altro brand attivo</div>
                    )}
                    {selected.relazione_pregressa && (
                      <InfoRow label="Relazione pregressa" value={<span style={{ lineHeight:1.7 }}>{selected.relazione_pregressa}</span>}/>
                    )}
                  </div>
                </Section>
              )}

              {selected.notes && (
                <Section title="Note">
                  <div style={{ fontSize:14, color:CREAM, lineHeight:1.7, whiteSpace:'pre-line' }}>{selected.notes}</div>
                </Section>
              )}

              {/* Storico Commerciale — preventivi e ordini collegati a
                  questo club via client_id, indipendentemente dallo stage. */}
              {isClub && (
                <Section title="Storico commerciale" count={ordersOf(selected).length || null}>
                  <CommercialHistory orders={ordersOf(selected)} emptyText="Nessun preventivo o ordine collegato ancora"
                    onOpen={onOpenOrder ? (o) => { closeModal(); onOpenOrder(o) } : undefined}/>
                </Section>
              )}

              {/* Campionature */}
              <SampleTimeline
                shipments={samplesOf(selected.id)}
                compact
                onNew={newSample}
                emptyText="Nessun campione inviato a questo contatto"/>

              {/* Prospect Finder — solo per i club: se non lo segui più
                  per ora, lo invii come ibernato a Prospect Finder così
                  non lo ricontatta in automatico mentre lo gestisci tu. */}
              {isClub && (
                <Section title="Prospect Finder">
                  {selected.hibernated_at ? (
                    <>
                      <div style={{ ...note, marginBottom:14 }}>
                        Ibernato il {selected.hibernated_at.slice(0,10).split('-').reverse().join('/')} — lo segue Prospect Finder,
                        è fuori dalla pipeline attiva. Riattivalo quando torna in gioco.
                      </div>
                      <button style={btnStyle(false)} disabled={hibSending} onClick={handleReactivate}>
                        {hibSending ? 'Attendi…' : 'Riattiva in pipeline'}
                      </button>
                    </>
                  ) : !hibForm ? (
                    <>
                      <div style={{ ...note, marginBottom:14 }}>
                        Se questo club si ferma (non ora, magari tra qualche mese) puoi inviarlo a Prospect Finder come ibernato, così non lo ricontatta in automatico mentre lo segui tu.
                      </div>
                      <button style={btnStyle(false)} onClick={() => setHibForm({ motivo:'pausa' })}>
                        Invia a Prospect Finder come ibernato
                      </button>
                    </>
                  ) : (
                    <div style={{ maxWidth:420 }}>
                      <label style={s.label}>Motivo</label>
                      <select style={{ ...inp, cursor:'pointer', marginBottom:14 }} value={hibForm.motivo}
                        onChange={e => setHibForm(f => ({ ...f, motivo:e.target.value }))}>
                        {STANDBY_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                      </select>
                      <div style={{ display:'flex', gap:8 }}>
                        <button style={btnStyle(false)} disabled={hibSending} onClick={() => setHibForm(null)}>Annulla</button>
                        <button style={btnStyle(false)} disabled={hibSending} onClick={handleSendToProspectFinder}>
                          {hibSending ? 'Invio…' : 'Conferma invio'}
                        </button>
                      </div>
                    </div>
                  )}
                  {hibResult && (
                    <div style={{ marginTop:12, fontSize:13, color: hibResult.ok ? SUCCESS : ALERT }}>
                      {hibResult.ok ? '✓ ' : '⚠ '}{hibResult.message}
                    </div>
                  )}
                </Section>
              )}
            </div>

            {/* ── Destra: attività ── */}
            <aside style={{ flex:'1 1 380px', minWidth:0, background:SURFACE, border:`1px solid ${LINE}`, borderRadius:14, padding:'22px 24px' }}>
              <ProspectActivities prospect={selected}
                showReward={selected.contact_type === 'ambassador' || selected.contact_type === 'segnalatore'}
                onSave={payload => onSaveActivity(selected.id, payload)}
                onDelete={act => onDeleteActivity(selected.id, act)}
                onAdvanceStage={handleStageClick}/>
            </aside>
          </div>
        </div>
      )}

      {/* ── Finestre Nuovo / Modifica ── */}
      {(editForm || newForm) && (
        <div style={{ position:'fixed', top:0, left:0, right:0, bottom:0, background:OVERLAY, zIndex:600, display:'flex', alignItems:'center', justifyContent:'center', padding:'32px 20px' }}
          onClick={() => editForm ? setEditForm(null) : setNewForm(null)}>
          <div role="dialog" aria-label={editForm ? 'Modifica prospect' : 'Nuovo prospect'} style={{ background:SURFACE, border:`1px solid ${LINE_STRONG}`, borderRadius:16, width:'100%', maxWidth:600, overflow:'hidden' }}
            onClick={e => e.stopPropagation()}>
            {editForm
              ? <ProspectForm form={editForm} setForm={setEditForm} prospects={prospects}
                  onSave={handleSaveEdit} onCancel={() => setEditForm(null)} saving={saving} title="Modifica Prospect"/>
              : <ProspectForm form={newForm} setForm={setNewForm} prospects={prospects}
                  onSave={handleCreate} onCancel={() => setNewForm(null)} saving={saving} title="Nuovo Prospect"/>}
          </div>
        </div>
      )}
    </div>
  )
}
