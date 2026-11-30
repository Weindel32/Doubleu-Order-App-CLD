import { askConfirm } from '../components/ConfirmDialog.jsx'
import { useState, useEffect } from 'react'
import { GOLD, MUTED, CREAM, CLAY, BORDER, GREEN, NAVY, CLAY_TEXT, GREEN_TEXT } from '../tokens.js'
import { s, btnStyle, btnGoldStyle } from '../tokens.js'
import StatCard from '../components/StatCard.jsx'
import ProspectActivities, { ActivitySummary } from '../components/ProspectActivities.jsx'
import { fmtDay } from '../lib/activities.js'
import SampleTimeline from '../components/SampleTimeline.jsx'
import CommercialHistory from '../components/CommercialHistory.jsx'
import WebRequests from '../components/WebRequests.jsx'
import { shipmentFromProspect } from '../components/SampleModal.jsx'
import { STANDBY_REASONS, sendToProspectFinder, sendResultMessage } from '../lib/prospectFinder.js'
import { ChannelOptions, channelLabel } from '../utils/channels.jsx'

// ─── Config ──────────────────────────────────────────────────────
const STAGE_CFG = {
  contatto:     { color: MUTED,     border: 'rgba(138,154,181,0.39)',  bg: 'rgba(138,154,181,0.17)' },
  sample:       { color: '#8fbcf0', border: 'rgba(90,130,184,0.45)',  bg: 'rgba(90,130,184,0.21)'  },
  negoziazione: { color: GOLD,      border: 'rgba(184,150,90,0.45)',  bg: 'rgba(184,150,90,0.21)'  },
  won:          { color: GREEN_TEXT,     border: 'rgba(74,158,110,0.45)',  bg: 'rgba(74,158,110,0.21)'  },
  lost:         { color: CLAY_TEXT,      border: 'rgba(196,98,58,0.39)',    bg: 'rgba(196,98,58,0.17)'   },
}
const STAGES = ['contatto','sample','negoziazione','won','lost']

const CT_CFG = {
  cliente:     { color: GOLD,     border: 'rgba(184,150,90,0.39)',  bg: 'rgba(184,150,90,0.21)'  },
  ambassador:  { color: '#8fbcf0',border: 'rgba(90,130,184,0.45)', bg: 'rgba(90,130,184,0.21)'  },
  segnalatore: { color: GREEN_TEXT,    border: 'rgba(74,158,110,0.39)',  bg: 'rgba(74,158,110,0.21)'  },
}
const CONTACT_TYPES   = ['cliente','ambassador','segnalatore']
// Etichette mostrate in UI (il valore 'segnalatore' resta invariato nel database)
const CT_LABELS       = { cliente:'cliente', ambassador:'ambassador', segnalatore:'referral' }
const LANGUAGES       = ['it','de','es','en']
const EMPTY_PROSPECT = () => ({
  name:'', category:'', city:'', province:'', country:'', channel_origin:'',
  stage:'contatto', deal_value_est:'', contact_name:'', contact_email:'',
  contact_phone:'', language:'', notes:'',
  contact_type:'cliente', referred_by:'', vincolo_altro_brand:false,
  relazione_pregressa:'',
})

// ─── Sub-components ───────────────────────────────────────────────
function StageBadge({ stage }) {
  const c = STAGE_CFG[stage] || STAGE_CFG.contatto
  return (
    <span style={{ display:'inline-block', padding:'3px 10px', borderRadius:2, fontSize:11, letterSpacing:2, background:c.bg, color:c.color, border:`1px solid ${c.border}` }}>
      {stage}
    </span>
  )
}

// Badge sintetico sullo stato del preventivo più rilevante collegato al
// club (attivo > standby > perso), visibile direttamente nella card senza
// dover aprire il dettaglio.
function QuoteStatusBadge({ orders }) {
  const active  = orders.find(o => o.status === 'PREVENTIVO' && !o.lost && !o.standby)
  const standby = orders.find(o => o.standby && !o.lost)
  const lost    = orders.find(o => o.lost)
  const cfg = active  ? { label:'Preventivo attivo',        color:'#8fbcf0', bg:'rgba(90,130,184,0.21)', border:'rgba(90,130,184,0.45)' }
    :        standby ? { label:'Preventivo in standby',     color:GOLD,      bg:'rgba(184,150,90,0.21)', border:'rgba(184,150,90,0.45)' }
    :        lost    ? { label:'Preventivo perso',          color:CLAY_TEXT,      bg:'rgba(196,98,58,0.21)',  border:'rgba(196,98,58,0.39)'   }
    :        null
  if (!cfg) return null
  return (
    <span style={{ display:'inline-block', padding:'3px 10px', borderRadius:2, fontSize:11, letterSpacing:1.5, background:cfg.bg, color:cfg.color, border:`1px solid ${cfg.border}` }}>
      {cfg.label}
    </span>
  )
}

function CTChip({ ct }) {
  const c = CT_CFG[ct] || CT_CFG.cliente
  return (
    <span style={{ display:'inline-block', padding:'2px 8px', borderRadius:2, fontSize:11, letterSpacing:1, background:c.bg, color:c.color, border:`1px solid ${c.border}` }}>
      {CT_LABELS[ct] || ct}
    </span>
  )
}

function InfoRow({ label, value }) {
  return (
    <div>
      <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:3 }}>{label}</div>
      <div style={{ fontSize:13, color:CREAM }}>{value}</div>
    </div>
  )
}

const inp = { ...s.input }

// ─── Prospect form (create / edit) ───────────────────────────────
function ProspectForm({ form, setForm, prospects, onSave, onCancel, saving, title }) {
  const others = prospects.filter(p => p.id !== form.id)
  return (
    <div>
      <div style={{ background:'rgba(255,255,255,0.06)', padding:'20px 28px', borderBottom:`1px solid ${BORDER}`, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:22, color:CREAM, letterSpacing:2 }}>{title}</div>
        <button onClick={onCancel} style={{ background:'none', border:'none', color:MUTED, fontSize:24, cursor:'pointer', lineHeight:1 }}>×</button>
      </div>
      <div style={{ padding:'24px 28px', overflowY:'auto', maxHeight:'75vh' }}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>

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

          <div style={{ gridColumn:'span 2', display:'flex', alignItems:'center', gap:12 }}>
            <input type="checkbox" id="vincolo" checked={form.vincolo_altro_brand} onChange={e => setForm(f => ({ ...f, vincolo_altro_brand:e.target.checked }))} style={{ cursor:'pointer', width:16, height:16, accentColor:CLAY }}/>
            <label htmlFor="vincolo" style={{ fontSize:12, color:CREAM, cursor:'pointer' }}>Vincolo con altro brand</label>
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

        <div style={{ display:'flex', gap:8, marginTop:20 }}>
          <button style={{ ...btnGoldStyle, padding:'8px 24px' }} onClick={onSave} disabled={saving || !form.name.trim()}>
            {saving ? 'Salvataggio…' : 'Salva'}
          </button>
          <button style={{ ...btnStyle(false), padding:'8px 20px' }} onClick={onCancel}>Annulla</button>
        </div>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────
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

  return (
    <div>
      {!selected && (
      <>
      {/* Top bar */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div>
          <div style={s.pageTitle}>Prospects</div>
          <div style={s.pageSub}>Pipeline commerciale e segnalatori</div>
        </div>
        <button style={{ ...btnGoldStyle, marginTop:8 }}
          onClick={() => setNewForm({ ...EMPTY_PROSPECT(), contact_type: isRete ? 'segnalatore' : 'cliente' })}>
          {isRete ? '+ Nuovo Contatto' : '+ Nuovo Club'}
        </button>
      </div>

      <WebRequests prospects={prospects} onUpsert={onUpsert} onAddActivity={onAddActivity}
        onOpenProspect={id => { setTab('club'); setSelectedId(id) }}/>

      {/* Tabs */}
      <div style={{ display:'flex', borderBottom:`1px solid ${BORDER}`, marginBottom:24 }}>
        {[{ k:'club', label:`Pipeline Club (${activeClubs.length})` }, { k:'rete', label:`Ambassador / Referral (${rete.length})` }].map(t => (
          <button key={t.k} onClick={() => { setTab(t.k); setFilterStage('all'); setFilterCT('all') }}
            style={{ padding:'12px 24px', background:'transparent', border:'none', borderBottom: tab===t.k ? `2px solid ${GOLD}` : '2px solid transparent', color: tab===t.k ? GOLD : MUTED, fontSize:11, letterSpacing:2, textTransform:'uppercase', cursor:'pointer', marginBottom:-1 }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Stats */}
      {isRete ? (
        <div style={s.grid4}>
          <StatCard label="Contatti"       value={rete.length} sub="Ambassador e referral"/>
          <StatCard label="Segnalazioni"   value={totalReferrals} sub="Club presentati"/>
          <StatCard label="Riconoscimenti" value={totalRewards > 0 ? `€ ${totalRewards.toLocaleString('it-IT',{maximumFractionDigits:0})}` : '—'} accent
            sub={totalRewards > 0
              ? [totalProvv > 0 && `€ ${totalProvv.toLocaleString('it-IT',{maximumFractionDigits:0})} provvigioni`, totalProd > 0 && `€ ${totalProd.toLocaleString('it-IT',{maximumFractionDigits:0})} prodotto`].filter(Boolean).join(' · ')
              : 'Provvigioni e prodotto'}/>
          <StatCard label="Azioni Scadute" value={reteOverdue} sub="Da completare"/>
        </div>
      ) : (
        <div style={s.grid4}>
          <StatCard label="Club"           value={activeClubs.length} sub={hibernatedCount ? `+${hibernatedCount} ibernati` : undefined}/>
          <StatCard label="Won"            value={activeClubs.filter(p => p.stage==='won').length} sub="Convertiti"/>
          <StatCard label="Pipeline Est."  value={pipeline > 0 ? `€ ${pipeline.toLocaleString('it-IT',{maximumFractionDigits:0})}` : '—'} accent/>
          <StatCard label="Azioni Scadute" value={overdueCount} sub="Da completare"/>
        </div>
      )}

      <div style={s.divider}/>

      {/* Search + filtri */}
      <div style={{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap', alignItems:'center' }}>
        <input style={{ ...inp, maxWidth:260, flex:'1 1 180px' }}
          placeholder="Cerca per nome o email…"
          value={search} onChange={e => setSearch(e.target.value)}/>

        {isRete ? (
          <div style={{ display:'flex', gap:5, flexWrap:'wrap' }}>
            {['all','ambassador','segnalatore'].map(ct => (
              <button key={ct} onClick={() => setFilterCT(ct)}
                style={{ padding:'5px 12px', borderRadius:3, fontSize:11, letterSpacing:1.5, cursor:'pointer', border:`1px solid ${filterCT===ct ? (CT_CFG[ct]?.border||GOLD) : BORDER}`, background: filterCT===ct ? (CT_CFG[ct]?.bg||'rgba(184,150,90,0.17)') : 'transparent', color: filterCT===ct ? (CT_CFG[ct]?.color||GOLD) : MUTED }}>
                {ct === 'all' ? 'Tutti' : (CT_LABELS[ct] || ct)}
              </button>
            ))}
          </div>
        ) : (
          <div style={{ display:'flex', gap:5, flexWrap:'wrap' }}>
            {['all',...STAGES,...(hibernatedCount ? ['ibernati'] : [])].map(st => (
              <button key={st} onClick={() => setFilterStage(st)}
                style={{ padding:'5px 12px', borderRadius:3, fontSize:11, letterSpacing:1.5, cursor:'pointer', border:`1px solid ${filterStage===st ? (STAGE_CFG[st]?.border||GOLD) : BORDER}`, background: filterStage===st ? (STAGE_CFG[st]?.bg||'rgba(184,150,90,0.17)') : 'transparent', color: filterStage===st ? (STAGE_CFG[st]?.color||GOLD) : MUTED }}>
                {st === 'all' ? 'Tutti' : st === 'ibernati' ? `ibernati (${hibernatedCount})` : st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div style={{ textAlign:'center', padding:'60px 0', color:MUTED }}>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:24 }}>
            {(isRete ? rete : clubs).length === 0
              ? (isRete ? 'Nessun contatto ancora' : 'Nessun club in pipeline')
              : 'Nessun risultato per i filtri attivi'}
          </div>
        </div>
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
          {filtered.map(p => {
            const zona    = [p.city, p.province, p.country].filter(Boolean).join(', ')
            const sub     = [p.contact_name, channelLabel(p.channel_origin), zona].filter(Boolean).join('  ·  ')
            const nRef     = isRete ? referredBy(p.id).length : 0
            const rewProvv = isRete ? rewardsOf(p,'provvigione') : 0
            const rewProd  = isRete ? rewardsOf(p,'prodotto') : 0
            return (
              <div key={p.id} className="du-card" onClick={() => setSelectedId(p.id)}
                style={{ display:'flex', alignItems:'center', gap:20, padding:'16px 22px', background:'rgba(255,255,255,0.05)', border:`1px solid ${BORDER}`, borderRadius:10, cursor:'pointer', flexWrap:'wrap' }}>

                {/* Nome + badge + dettagli */}
                <div style={{ flex:'1 1 260px', minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
                    <span style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:20, color:CREAM, letterSpacing:0.5 }}>{p.name}</span>
                    {isRete ? <CTChip ct={p.contact_type}/> : <StageBadge stage={p.stage}/>}
                    {!isRete && <QuoteStatusBadge orders={ordersOf(p)}/>}
                    {p.hibernated_at && (
                      <span style={{ display:'inline-block', padding:'3px 10px', borderRadius:2, fontSize:11, letterSpacing:2, background:'rgba(184,150,90,0.21)', color:GOLD, border:'1px solid rgba(184,150,90,0.39)' }}>
                        ibernato
                      </span>
                    )}
                  </div>
                  {sub && (
                    <div style={{ fontSize:11, color:MUTED, marginTop:5, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                      {sub}
                    </div>
                  )}
                  {/* Ultima attività ed eventuale prossimo passo con scadenza */}
                  <ActivitySummary prospect={p}/>
                </div>

                {isRete ? (
                  <>
                    {/* Segnalazioni */}
                    <div style={{ textAlign:'right', flexShrink:0, minWidth:80 }}>
                      <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:2 }}>SEGNALAZIONI</div>
                      <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:18, color: nRef > 0 ? GREEN : MUTED }}>{nRef}</div>
                    </div>
                    {/* Riconoscimenti — solo se presenti, distinti per tipo */}
                    {rewProvv > 0 && (
                      <div style={{ textAlign:'right', flexShrink:0, minWidth:90 }}>
                        <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:2 }}>PROVVIGIONI</div>
                        <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:18, color:GOLD }}>
                          € {rewProvv.toLocaleString('it-IT',{maximumFractionDigits:0})}
                        </div>
                      </div>
                    )}
                    {rewProd > 0 && (
                      <div style={{ textAlign:'right', flexShrink:0, minWidth:90 }}>
                        <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:2 }}>PRODOTTO</div>
                        <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:18, color:'#8fbcf0' }}>
                          € {rewProd.toLocaleString('it-IT',{maximumFractionDigits:0})}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  /* Valore stimato — solo se presente */
                  p.deal_value_est && (
                    <div style={{ textAlign:'right', flexShrink:0, minWidth:80 }}>
                      <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:2 }}>VALORE EST.</div>
                      <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:18, color:GOLD }}>
                        € {parseFloat(p.deal_value_est).toLocaleString('it-IT',{maximumFractionDigits:0})}
                      </div>
                    </div>
                  )
                )}

                {/* Azioni */}
                <div onClick={e => e.stopPropagation()} style={{ display:'flex', gap:6, flexShrink:0, marginLeft:'auto' }}>
                  <button style={{ ...btnGoldStyle, padding:'6px 16px', fontSize:11 }} onClick={() => setSelectedId(p.id)}>Apri</button>
                  <button disabled={deleting}
                    style={{ padding:'6px 16px', fontSize:11, letterSpacing:1.5, cursor:'pointer', borderRadius:3, background:'transparent', border:'1px solid rgba(196,98,58,0.45)', color:CLAY_TEXT }}
                    onClick={() => handleDelete(p)}>
                    Elimina
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      </>
      )}

      {/* ── Scheda prospect a pagina intera ── */}
      {selected && !editForm && (
        <div>
          <button onClick={closeModal}
            style={{ background:'none', border:'none', color:GOLD, fontSize:11, letterSpacing:1.5, cursor:'pointer', padding:0, marginBottom:16, display:'inline-flex', alignItems:'center', gap:6 }}>
            ← Torna ai Prospect
          </button>
          <div style={{ background:'#1e2d50', border:`1px solid ${BORDER}`, borderRadius:14, overflow:'hidden' }}>

            {/* Header */}
            <div style={{ background:'rgba(255,255,255,0.06)', padding:'22px 32px', borderBottom:`1px solid ${BORDER}`, display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
              <div>
                <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:28, color:CREAM, letterSpacing:2 }}>{selected.name}</div>
                <div style={{ display:'flex', gap:10, marginTop:8, flexWrap:'wrap', alignItems:'center' }}>
                  {selected.contact_type === 'cliente' && <StageBadge stage={selected.stage}/>}
                  <CTChip ct={selected.contact_type}/>
                  {selected.channel_origin && <span style={{ fontSize:11, color:MUTED }}>{channelLabel(selected.channel_origin)}</span>}
                  {selected.vincolo_altro_brand && (
                    <span style={{ fontSize:11, letterSpacing:1, color:CLAY_TEXT, background:'rgba(196,98,58,0.14)', border:'1px solid rgba(196,98,58,0.39)', padding:'2px 8px', borderRadius:2 }}>VINCOLO BRAND</span>
                  )}
                </div>
              </div>
              <div style={{ display:'flex', gap:10, alignItems:'center' }}>
                {onNewSample && (
                  <button style={{ ...btnStyle(false), padding:'7px 18px', fontSize:11 }}
                    onClick={() => { const p = selected; closeModal(); onNewSample(shipmentFromProspect(p)) }}>
                    + Campioni
                  </button>
                )}
                {selected.contact_type === 'cliente' && onNewQuote && (
                  <button style={{ ...btnGoldStyle, padding:'7px 18px', fontSize:11 }}
                    onClick={() => { onNewQuote(selected); closeModal() }}>
                    + Preventivo
                  </button>
                )}
                <button style={{ ...btnStyle(false), padding:'7px 18px', fontSize:11 }}
                  onClick={() => setEditForm({ id:selected.id, ...selected, prospect_activities:undefined, deal_value_est: selected.deal_value_est||'', referred_by: selected.referred_by||'' })}>
                  Modifica
                </button>
                <button disabled={deleting}
                  style={{ padding:'7px 18px', fontSize:11, letterSpacing:1.5, cursor:'pointer', borderRadius:3, background:'transparent', border:'1px solid rgba(196,98,58,0.45)', color:CLAY_TEXT }}
                  onClick={() => handleDelete(selected)}>
                  {deleting ? 'Eliminazione…' : 'Elimina'}
                </button>
                <button onClick={closeModal} style={{ background:'none', border:'none', color:MUTED, fontSize:24, cursor:'pointer', lineHeight:1 }}>×</button>
              </div>
            </div>

            <div style={{ padding:'24px 32px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:24 }}>

              {/* ── Left: info ── */}
              <div>
                {/* Stage selector — solo per i club */}
                {selected.contact_type === 'cliente' && (
                  <div style={{ ...s.card, marginBottom:16 }}>
                    <div style={s.cardTitle}>Avanza Stage</div>
                    <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                      {STAGES.map(st => {
                        const c = STAGE_CFG[st]
                        const active = selected.stage === st
                        return (
                          <button key={st} onClick={() => handleStageClick(st)}
                            style={{ padding:'6px 14px', borderRadius:3, border:`1px solid ${active ? c.border : BORDER}`, background: active ? c.bg : 'transparent', color: active ? c.color : MUTED, cursor:'pointer', fontSize:11, letterSpacing:1.5, fontWeight: active ? 700 : 400 }}>
                            {st}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Club segnalati — solo per la rete */}
                {selected.contact_type !== 'cliente' && (
                  <div style={{ ...s.card, marginBottom:16 }}>
                    <div style={s.cardTitle}>Club Segnalati ({referredBy(selected.id).length})</div>
                    {referredBy(selected.id).length === 0 ? (
                      <div style={{ fontSize:12, color:MUTED, fontStyle:'italic' }}>Nessuna segnalazione ancora</div>
                    ) : (
                      <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                        {referredBy(selected.id).map(c => (
                          <div key={c.id} onClick={() => setSelectedId(c.id)}
                            style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, padding:'10px 14px', background:'rgba(255,255,255,0.05)', borderRadius:6, border:`1px solid ${BORDER}`, cursor:'pointer' }}>
                            <span style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:16, color:CREAM, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{c.name}</span>
                            <StageBadge stage={c.stage}/>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Contatto */}
                <div style={{ ...s.card, marginBottom:16 }}>
                  <div style={s.cardTitle}>Contatto</div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                    {selected.contact_name  && <InfoRow label="REFERENTE"     value={selected.contact_name}/>}
                    {selected.contact_email && <InfoRow label="EMAIL"         value={selected.contact_email}/>}
                    {selected.contact_phone && <InfoRow label="TELEFONO"      value={selected.contact_phone}/>}
                    {selected.language      && <InfoRow label="LINGUA"        value={selected.language}/>}
                    {selected.city     && <InfoRow label="CITTÀ"    value={selected.city}/>}
                    {selected.province && <InfoRow label="PROVINCIA" value={selected.province}/>}
                    {selected.country  && <InfoRow label="PAESE"     value={selected.country}/>}
                    {selected.deal_value_est && <InfoRow label="VALORE EST."  value={`€ ${parseFloat(selected.deal_value_est).toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})}`}/>}
                    {selected.next_action_date && (
                      <InfoRow label="PROSSIMA AZIONE"
                        value={<span style={{ color: selected.next_action_date <= today ? CLAY : CREAM }}>{fmtDay(selected.next_action_date)}</span>}/>
                    )}
                  </div>
                </div>

                {/* Storico Commerciale — preventivi e ordini collegati a
                    questo club via client_id, indipendentemente dallo stage. */}
                {selected.contact_type === 'cliente' && (
                  <div style={{ ...s.card, marginBottom:16 }}>
                    <div style={s.cardTitle}>Storico Commerciale</div>
                    <CommercialHistory orders={ordersOf(selected)} emptyText="Nessun preventivo o ordine collegato ancora"
                      onOpen={onOpenOrder ? (o) => { closeModal(); onOpenOrder(o) } : undefined}/>
                  </div>
                )}

                {/* Prospect Finder — solo per i club: se non lo segui più
                    per ora, lo invii come ibernato a Prospect Finder così
                    non lo ricontatta in automatico mentre lo gestisci tu. */}
                {selected.contact_type === 'cliente' && (
                  <div style={{ ...s.card, marginBottom:16, border:`1px solid ${GOLD}`, background:'rgba(184,150,90,0.13)' }}>
                    <div style={s.cardTitle}>Prospect Finder</div>
                    {selected.hibernated_at ? (
                      <>
                        <div style={{ fontSize:12, color:MUTED, lineHeight:1.6, marginBottom:12 }}>
                          Ibernato il {selected.hibernated_at.slice(0,10).split('-').reverse().join('/')} — lo segue Prospect Finder,
                          è fuori dalla pipeline attiva. Riattivalo quando torna in gioco.
                        </div>
                        <button style={{ ...btnGoldStyle, padding:'6px 16px', fontSize:11 }}
                          disabled={hibSending} onClick={handleReactivate}>
                          {hibSending ? 'Attendi…' : 'Riattiva in pipeline'}
                        </button>
                      </>
                    ) : !hibForm ? (
                      <>
                        <div style={{ fontSize:12, color:MUTED, lineHeight:1.6, marginBottom:12 }}>
                          Se questo club si ferma (non ora, magari tra qualche mese) puoi inviarlo a Prospect Finder come ibernato, così non lo ricontatta in automatico mentre lo segui tu.
                        </div>
                        <button style={{ padding:'8px 18px', fontSize:11, letterSpacing:1.5, textTransform:'uppercase', fontWeight:600, border:'none', borderRadius:6, cursor:'pointer', background:GOLD, color:NAVY }}
                          onClick={() => setHibForm({ motivo:'pausa' })}>
                          Invia a Prospect Finder come ibernato
                        </button>
                      </>
                    ) : (
                      <div>
                        <label style={s.label}>Motivo</label>
                        <select style={{ ...inp, cursor:'pointer', marginBottom:12 }} value={hibForm.motivo}
                          onChange={e => setHibForm(f => ({ ...f, motivo:e.target.value }))}>
                          {STANDBY_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                        <div style={{ display:'flex', gap:8 }}>
                          <button style={{ ...btnGoldStyle, padding:'6px 16px', fontSize:11 }}
                            disabled={hibSending} onClick={handleSendToProspectFinder}>
                            {hibSending ? 'Invio…' : 'Conferma invio'}
                          </button>
                          <button style={{ ...btnStyle(false), padding:'6px 14px', fontSize:11 }}
                            disabled={hibSending} onClick={() => setHibForm(null)}>
                            Annulla
                          </button>
                        </div>
                      </div>
                    )}
                    {hibResult && (
                      <div style={{ marginTop:12, fontSize:11, color: hibResult.ok ? GREEN : CLAY }}>
                        {hibResult.ok ? '✓ ' : '⚠ '}{hibResult.message}
                      </div>
                    )}
                  </div>
                )}

                {/* Relazione */}
                {(selected.referred_by || selected.relazione_pregressa || selected.vincolo_altro_brand) && (
                  <div style={{ ...s.card, marginBottom:16 }}>
                    <div style={s.cardTitle}>Relazione</div>
                    {selected.referred_by && (
                      <InfoRow label="SEGNALATO DA" value={prospects.find(p => p.id === selected.referred_by)?.name || '—'}/>
                    )}
                    {selected.vincolo_altro_brand && (
                      <div style={{ fontSize:12, color:CLAY_TEXT, marginTop:8 }}>⚠ Vincolo con altro brand attivo</div>
                    )}
                    {selected.relazione_pregressa && (
                      <div style={{ marginTop:10 }}>
                        <div style={{ fontSize:11, color:MUTED, letterSpacing:2, marginBottom:3 }}>RELAZIONE PREGRESSA</div>
                        <div style={{ fontSize:12, color:CREAM, lineHeight:1.7 }}>{selected.relazione_pregressa}</div>
                      </div>
                    )}
                  </div>
                )}

                {selected.notes && (
                  <div style={{ ...s.card, marginBottom:16 }}>
                    <div style={s.cardTitle}>Note</div>
                    <div style={{ fontSize:12, color:CREAM, lineHeight:1.7 }}>{selected.notes}</div>
                  </div>
                )}

                {/* Campionature */}
                <SampleTimeline
                  shipments={samplesOf(selected.id)}
                  compact
                  onNew={onNewSample ? () => { const p = selected; closeModal(); onNewSample(shipmentFromProspect(p)) } : undefined}
                  emptyText="Nessun campione inviato a questo contatto"/>
              </div>

              {/* ── Right: activities ── */}
              <div>
                <div style={s.card}>
                  <ProspectActivities prospect={selected}
                    showReward={selected.contact_type === 'ambassador' || selected.contact_type === 'segnalatore'}
                    onSave={payload => onSaveActivity(selected.id, payload)}
                    onDelete={act => onDeleteActivity(selected.id, act)}
                    onAdvanceStage={handleStageClick}/>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ── Edit modal ── */}
      {editForm && (
        <div style={{ position:'fixed', top:0, left:0, right:0, bottom:0, background:'rgba(0,0,0,0.7)', zIndex:600, display:'flex', alignItems:'center', justifyContent:'center', padding:'32px 20px' }}
          onClick={() => setEditForm(null)}>
          <div style={{ background:'#1e2d50', border:`1px solid ${BORDER}`, borderRadius:14, width:'100%', maxWidth:600 }}
            onClick={e => e.stopPropagation()}>
            <ProspectForm form={editForm} setForm={setEditForm} prospects={prospects}
              onSave={handleSaveEdit} onCancel={() => setEditForm(null)} saving={saving} title="Modifica Prospect"/>
          </div>
        </div>
      )}

      {/* ── New prospect modal ── */}
      {newForm && (
        <div style={{ position:'fixed', top:0, left:0, right:0, bottom:0, background:'rgba(0,0,0,0.7)', zIndex:600, display:'flex', alignItems:'center', justifyContent:'center', padding:'32px 20px' }}
          onClick={() => setNewForm(null)}>
          <div style={{ background:'#1e2d50', border:`1px solid ${BORDER}`, borderRadius:14, width:'100%', maxWidth:600 }}
            onClick={e => e.stopPropagation()}>
            <ProspectForm form={newForm} setForm={setNewForm} prospects={prospects}
              onSave={handleCreate} onCancel={() => setNewForm(null)} saving={saving} title="Nuovo Prospect"/>
          </div>
        </div>
      )}
    </div>
  )
}
