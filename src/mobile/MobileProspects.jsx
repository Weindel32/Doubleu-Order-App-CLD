import { askConfirm } from '../components/ConfirmDialog.jsx'
import { useState } from 'react'
import { MUTED, CREAM, FAINT, BRASS, STEEL, SUCCESS, ALERT, LINE_SOFT, NUMS } from '../tokens.js'
import { BackButton, DetailHeader, Section, InfoRow, sectionText, dotChip, neutralChip, fieldLabel, Field, primaryBtn, ghostBtn, dangerBtn, Segment, ListMeta, emptyText, listStyle, rowStyle, nameStyle, metaStyle, SectionHead } from './ui.jsx'
import ProspectActivities, { ActivitySummary } from '../components/ProspectActivities.jsx'
import { fmtDay } from '../lib/activities.js'
import WebRequests from '../components/WebRequests.jsx'
import { STANDBY_REASONS, sendToProspectFinder, sendResultMessage } from '../lib/prospectFinder.js'
import { ChannelOptions, channelLabel } from '../utils/channels.jsx'

// ─── Config (allineata alla pagina desktop) ──────────────────────
// Stadio: chip con pallino. Tipo contatto: chip neutro. I valori salvati non cambiano.
const STAGE_DOT   = { contatto: FAINT, sample: STEEL, negoziazione: BRASS, won: SUCCESS, lost: ALERT }
const STAGE_LABEL = { contatto: 'Contatto', sample: 'Sample', negoziazione: 'Negoziazione', won: 'Won', lost: 'Lost' }
const STAGES = ['contatto','sample','negoziazione','won','lost']
const CT_LABELS = { cliente:'cliente', ambassador:'ambassador', segnalatore:'referral' }

const fmt = n => '€ ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')

const labelStyle = fieldLabel

function StageChip({ stage }) {
  return <span style={{ ...dotChip(STAGE_DOT[stage] || FAINT), flexShrink: 0 }}>{STAGE_LABEL[stage] || stage}</span>
}
function TypeChip({ type }) {
  return <span style={neutralChip}>{CT_LABELS[type] || type}</span>
}

function BtnGold({ children, onClick, disabled, flex }) {
  return <button onClick={onClick} disabled={disabled} style={{ ...primaryBtn(disabled), flex: flex || 'none' }}>{children}</button>
}

function BtnGhost({ children, onClick, flex, danger, solid }) {
  const st = solid ? primaryBtn(false) : danger ? dangerBtn : ghostBtn
  return <button onClick={onClick} style={{ ...st, flex: flex || 'none' }}>{children}</button>
}

// ─── Form nuovo/modifica prospect ────────────────────────────────
function ProspectForm({ initial, isRete, prospects, onSave, onCancel }) {
  const [f, setF] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))

  const referrers = prospects.filter(p => p.contact_type !== 'cliente' && p.id !== f.id)

  const handleSave = async () => {
    if (!f.name?.trim()) { setError('Il nome è obbligatorio'); return }
    setSaving(true)
    await onSave(f)
    setSaving(false)
  }

  return (
    <div style={{ marginTop: 8, marginBottom: 20 }}>
      <SectionHead title={`${f.id ? 'Modifica' : 'Nuovo'} ${isRete ? 'contatto' : 'club'}`} style={{ marginBottom: 16 }}/>

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Nome{isRete ? '' : ' Club'} *</label>
        <Field value={f.name} autoCapitalize="words"
          onChange={e => { set('name', e.target.value); setError('') }}/>
        {error ? <div style={{ fontSize: 13, color: ALERT, marginTop: 5 }}>{error}</div> : null}
      </div>

      {isRete && (
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>Tipo</label>
          <Field as="select" value={f.contact_type} onChange={e => set('contact_type', e.target.value)}>
            <option value="segnalatore">referral</option>
            <option value="ambassador">ambassador</option>
          </Field>
        </div>
      )}

      {!isRete && (
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>Referente</label>
          <Field value={f.contact_name} autoCapitalize="words" onChange={e => set('contact_name', e.target.value)}/>
        </div>
      )}

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Telefono</label>
        <Field type="tel" inputMode="tel" value={f.contact_phone} onChange={e => set('contact_phone', e.target.value)}/>
      </div>

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Email</label>
        <Field type="email" inputMode="email" autoCapitalize="none" value={f.contact_email} onChange={e => set('contact_email', e.target.value)}/>
      </div>

      {/* Il paese non è solo anagrafica: decide la lingua della bolla
          campioni, che esce in inglese per i destinatari non italiani. */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
        <div>
          <label style={labelStyle}>Città</label>
          <Field autoCapitalize="words" value={f.city} onChange={e => set('city', e.target.value)}/>
        </div>
        <div>
          <label style={labelStyle}>Paese</label>
          <Field autoCapitalize="words" placeholder="es. Italia"
            value={f.country || ''} onChange={e => set('country', e.target.value)}/>
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <label style={labelStyle}>Canale</label>
        <Field as="select" value={f.channel_origin} onChange={e => set('channel_origin', e.target.value)}>
          <option value="">—</option>
          <ChannelOptions/>
        </Field>
      </div>

      {!isRete && (
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>Valore Est. (€)</label>
          <Field type="number" inputMode="decimal" placeholder="es. 2500" value={f.deal_value_est} onChange={e => set('deal_value_est', e.target.value)}/>
        </div>
      )}

      {!isRete && referrers.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>Segnalato da</label>
          <Field as="select" value={f.referred_by} onChange={e => set('referred_by', e.target.value)}>
            <option value="">— nessuno —</option>
            {referrers.map(p => <option key={p.id} value={p.id}>{p.name} ({CT_LABELS[p.contact_type] || p.contact_type})</option>)}
          </Field>
        </div>
      )}

      <div style={{ marginBottom: 20 }}>
        <label style={labelStyle}>Note</label>
        <Field as="textarea" style={{ minHeight: 90, resize: 'vertical' }} value={f.notes} onChange={e => set('notes', e.target.value)}/>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <BtnGhost flex={1} onClick={onCancel}>Annulla</BtnGhost>
        <BtnGold flex={2} onClick={handleSave} disabled={saving}>{saving ? 'Salvataggio...' : 'Salva'}</BtnGold>
      </div>
    </div>
  )
}

// ─── Dettaglio prospect ───────────────────────────────────────────
function ProspectDetail({ prospect: p, prospects, onBack, onSelectProspect, onUpsert, onSaveActivity, onDeleteActivity, onDelete, onSetHibernated }) {
  const [editing, setEditing] = useState(false)
  const [hibForm,    setHibForm]    = useState(null) // null | { motivo }
  const [hibSending, setHibSending] = useState(false)
  const [hibResult,  setHibResult]  = useState(null) // null | { ok, message }

  const isRete    = p.contact_type !== 'cliente'
  const today     = new Date().toISOString().slice(0,10)
  const referred  = prospects.filter(x => x.referred_by === p.id)

  const handleStageClick = async (stage) => {
    const { prospect_activities, ...rest } = p
    await onUpsert({ ...rest, stage })
  }

  const handleDeleteProspect = async () => {
    if (!(await askConfirm({ title: `Eliminare «${p.name}»?`, body: ['L\'operazione non è reversibile.'], confirmLabel: 'Elimina', tone: 'danger' }))) return
    const ok = await onDelete(p.id)
    if (ok) onBack()
  }

  // Riporta in pipeline un club ibernato. Tocca solo Order App: la scheda
  // resta su Prospect Finder, che la aggiornerà al prossimo contatto.
  const handleReactivate = async () => {
    if (hibSending) return
    setHibSending(true)
    setHibResult(null)
    const ok = await onSetHibernated(p.id, false)
    setHibResult(ok
      ? { ok: true,  message: 'Riportato in pipeline.' }
      : { ok: false, message: 'Riattivazione fallita, riprova.' })
    setHibSending(false)
  }

  const handleSendToProspectFinder = async () => {
    if (!hibForm || hibSending) return
    setHibSending(true)
    setHibResult(null)
    try {
      const data = await sendToProspectFinder(p, hibForm.motivo)
      // Da qui lo gestisce Prospect Finder: esce dalla pipeline attiva
      // senza essere cancellato.
      await onSetHibernated(p.id, true)
      setHibResult({ ok: true, message: sendResultMessage(data) })
      setHibForm(null)
    } catch (err) {
      setHibResult({ ok: false, message: err.message || 'Invio fallito, riprova.' })
    }
    setHibSending(false)
  }

  if (editing) {
    return (
      <div style={{ padding: '8px 16px', paddingBottom: 'calc(40px + env(safe-area-inset-bottom))' }}>
        <ProspectForm
          initial={{
            id: p.id, name: p.name || '', contact_type: p.contact_type,
            stage: p.stage, contact_name: p.contact_name || '',
            contact_phone: p.contact_phone || '', contact_email: p.contact_email || '',
            city: p.city || '', channel_origin: p.channel_origin || '',
            deal_value_est: p.deal_value_est || '',
            referred_by: p.referred_by || '', notes: p.notes || '',
            province: p.province, country: p.country, category: p.category,
            language: p.language, vincolo_altro_brand: p.vincolo_altro_brand,
            relazione_pregressa: p.relazione_pregressa, client_id: p.client_id,
          }}
          isRete={isRete} prospects={prospects}
          onSave={async (f) => { await onUpsert(f); setEditing(false) }}
          onCancel={() => setEditing(false)}
        />
      </div>
    )
  }

  return (
    <div style={{ padding: '0 16px', paddingBottom: 'calc(40px + env(safe-area-inset-bottom))' }}>
      <BackButton label="Prospect" onClick={onBack}/>

      <DetailHeader
        title={p.name}
        chips={<>
          <TypeChip type={p.contact_type}/>
          {!isRete && <StageChip stage={p.stage}/>}
        </>}
        meta={p.channel_origin ? channelLabel(p.channel_origin) : null}
      />

      {/* Stage advance — solo club */}
      {!isRete && (
        <section style={{ marginTop: 24 }}>
          <SectionHead title="Avanza stage" style={{ marginBottom: 10 }}/>
          <Segment label="Stage" wrap value={p.stage} onChange={handleStageClick}
            items={STAGES.map(st => ({ key: st, label: STAGE_LABEL[st], dot: STAGE_DOT[st] }))}/>
        </section>
      )}

      {/* Club segnalati — solo rete */}
      {isRete && (
        <section style={{ marginTop: 28 }}>
          <SectionHead title="Club segnalati" count={referred.length || ''}/>
          {referred.length === 0 ? (
            <div style={{ ...listStyle, padding: '14px 0', fontSize: 15, color: MUTED }}>Nessuna segnalazione ancora</div>
          ) : (
            <div style={listStyle}>
              {referred.map(c => (
                <button type="button" key={c.id} onClick={() => onSelectProspect(c.id)} style={{ ...rowStyle(), display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <span style={nameStyle}>{c.name}</span>
                  <StageChip stage={c.stage}/>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Contatti */}
      {(p.contact_name || p.contact_phone || p.contact_email || p.city || p.deal_value_est || p.next_action_date) && (
        <Section title="Contatto">
          <InfoRow label="Referente" value={p.contact_name} />
          <InfoRow label="Telefono" value={p.contact_phone} href={p.contact_phone ? `tel:${p.contact_phone}` : undefined} />
          <InfoRow label="Email" value={p.contact_email} href={p.contact_email ? `mailto:${p.contact_email}` : undefined} />
          {p.city && <InfoRow label="Città" value={[p.city, p.province, p.country].filter(Boolean).join(', ')} />}
          {p.deal_value_est && <InfoRow label="Valore est." value={fmt(parseFloat(p.deal_value_est))} />}
          {p.next_action_date && <InfoRow label="Prossima azione" value={fmtDay(p.next_action_date)} valueColor={p.next_action_date <= today ? ALERT : undefined} />}
        </Section>
      )}

      {p.notes && (
        <Section title="Note">
          <div style={sectionText}>{p.notes}</div>
        </Section>
      )}

      {/* Prospect Finder — solo club: se si ferma, lo invii come
          ibernato così non lo ricontatta in automatico */}
      {!isRete && (
        <Section title="Prospect Finder">
          <div style={{ padding: '14px 0', borderBottom: `1px solid ${LINE_SOFT}` }}>
            {p.hibernated_at ? (
              <>
                <div style={{ fontSize: 15, color: MUTED, lineHeight: 1.6, marginBottom: 12 }}>
                  Ibernato il {p.hibernated_at.slice(0,10).split('-').reverse().join('/')} — lo segue Prospect Finder,
                  è fuori dalla pipeline attiva.
                </div>
                <BtnGhost solid onClick={handleReactivate}>{hibSending ? 'Attendi…' : 'Riattiva in pipeline'}</BtnGhost>
              </>
            ) : !hibForm ? (
              <>
                <div style={{ fontSize: 15, color: MUTED, lineHeight: 1.6, marginBottom: 12 }}>
                  Se questo club si ferma per ora, invialo come ibernato a Prospect Finder — non lo ricontatterà in automatico mentre lo segui tu.
                </div>
                <BtnGhost onClick={() => setHibForm({ motivo: 'pausa' })}>Invia come ibernato</BtnGhost>
              </>
            ) : (
              <div>
                <Field as="select" style={{ marginBottom: 12 }} value={hibForm.motivo} aria-label="Motivo"
                  onChange={e => setHibForm(f => ({ ...f, motivo: e.target.value }))}>
                  {STANDBY_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                </Field>
                <div style={{ display: 'flex', gap: 10 }}>
                  <BtnGhost flex={1} solid onClick={handleSendToProspectFinder}>{hibSending ? 'Invio…' : 'Conferma invio'}</BtnGhost>
                  <BtnGhost flex={1} onClick={() => setHibForm(null)}>Annulla</BtnGhost>
                </div>
              </div>
            )}
            {hibResult && (
              <div style={{ marginTop: 12, fontSize: 14, color: hibResult.ok ? SUCCESS : ALERT }}>
                {hibResult.ok ? '✓ ' : '⚠ '}{hibResult.message}
              </div>
            )}
          </div>
        </Section>
      )}

      {/* Attività */}
      <Section>
        <div style={{ padding: '16px 0' }}>
          <ProspectActivities prospect={p} mobile showReward={isRete}
            onSave={payload => onSaveActivity(p.id, payload)}
            onDelete={act => onDeleteActivity(p.id, act)}
            onAdvanceStage={handleStageClick}/>
        </div>
      </Section>

      {/* Azioni */}
      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        <BtnGhost flex={1} onClick={() => setEditing(true)}>Modifica</BtnGhost>
        <BtnGhost flex={1} danger onClick={handleDeleteProspect}>Elimina</BtnGhost>
      </div>
    </div>
  )
}

// ─── Pagina principale ────────────────────────────────────────────
export default function MobileProspects({ prospects, onUpsert, onAddActivity, onSaveActivity, onDeleteActivity, onDelete, onSetHibernated }) {
  const [tab, setTab]           = useState('club')
  const [selectedId, setSelectedId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [showHib, setShowHib]   = useState(false)

  const isRete = tab === 'rete'
  const allClubs = prospects.filter(p => p.contact_type === 'cliente')
  const rete     = prospects.filter(p => p.contact_type !== 'cliente')
  // I club ibernati sono passati a Prospect Finder: restano salvati ma
  // fuori dalla pipeline, visibili solo attivando il loro filtro.
  const hibCount = allClubs.filter(p => p.hibernated_at).length
  const clubs    = allClubs.filter(p => showHib ? p.hibernated_at : !p.hibernated_at)
  const list     = isRete ? rete : clubs

  const referralCount = id => prospects.filter(x => x.referred_by === id).length
  const rewardsOf = (p, type) => (p.prospect_activities || []).filter(a => a.reward_type === type).reduce((s,a) => s + (parseFloat(a.reward_value)||0), 0)

  const selected = selectedId ? prospects.find(p => p.id === selectedId) : null

  if (selected) {
    return (
      <ProspectDetail
        key={selected.id}
        prospect={selected} prospects={prospects}
        onBack={() => setSelectedId(null)}
        onSelectProspect={setSelectedId}
        onUpsert={onUpsert}
        onSaveActivity={onSaveActivity} onDeleteActivity={onDeleteActivity}
        onDelete={onDelete} onSetHibernated={onSetHibernated}
      />
    )
  }

  return (
    <div style={{ padding: '8px 16px 20px' }}>

      <WebRequests mobile prospects={prospects} onUpsert={onUpsert} onAddActivity={onAddActivity}
        onOpenProspect={id => { setTab('club'); setSelectedId(id) }}/>

      {/* Club / rete */}
      <Segment label="Tipo contatto" fill value={tab} onChange={k => { setTab(k); setShowForm(false) }}
        items={[
          { key: 'club', label: 'Club', count: allClubs.filter(p => !p.hibernated_at).length },
          { key: 'rete', label: 'Ambassador / Referral', count: rete.length },
        ]}/>

      {/* Conteggio, ibernati e nuovo */}
      <ListMeta action={!showForm && <button onClick={() => setShowForm(true)} style={{ ...ghostBtn, minHeight: 44 }}>+ Nuovo</button>}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {list.length} {isRete ? 'contatti' : (showHib ? 'ibernati' : 'club in pipeline')}
          {!isRete && hibCount > 0 && (
            <button onClick={() => setShowHib(v => !v)} aria-pressed={showHib} style={{
              ...ghostBtn, minHeight: 44, fontSize: 14, padding: '0 12px',
              color: showHib ? CREAM : MUTED,
            }}>{showHib ? 'Torna alla pipeline' : `Ibernati (${hibCount})`}</button>
          )}
        </span>
      </ListMeta>

      {/* Form nuovo prospect */}
      {showForm && (
        <ProspectForm
          initial={{
            name:'', contact_type: isRete ? 'segnalatore' : 'cliente', stage:'contatto',
            contact_name:'', contact_phone:'', contact_email:'', city:'', country:'',
            channel_origin:'', deal_value_est:'', referred_by:'', notes:'',
          }}
          isRete={isRete} prospects={prospects}
          onSave={async (f) => { const ok = await onUpsert(f); if (ok) setShowForm(false) }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Lista */}
      {list.length === 0 && !showForm ? (
        <div style={emptyText}>{isRete ? 'Nessun contatto ancora' : 'Nessun club in pipeline'}</div>
      ) : (
        <div style={listStyle}>
          {list.map(p => {
            const nRef    = isRete ? referralCount(p.id) : 0
            const provv   = isRete ? rewardsOf(p, 'provvigione') : 0
            const prod    = isRete ? rewardsOf(p, 'prodotto') : 0
            return (
              <div key={p.id} role="button" tabIndex={0} onClick={() => setSelectedId(p.id)}
                onKeyDown={e => { if (e.key === 'Enter') setSelectedId(p.id) }} style={rowStyle()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div style={nameStyle}>{p.name}</div>
                  {isRete
                    ? <TypeChip type={p.contact_type}/>
                    : p.hibernated_at
                      ? <span style={neutralChip}>ibernato</span>
                      : <StageChip stage={p.stage}/>}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                  <div style={metaStyle}>
                    {[p.contact_name, p.city].filter(Boolean).join(' · ') || channelLabel(p.channel_origin) || ''}
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexShrink: 0, alignItems: 'baseline', fontVariantNumeric: NUMS }}>
                    {isRete ? (
                      <>
                        <span style={{ fontSize: 13, color: nRef > 0 ? SUCCESS : FAINT }}>{nRef} segnalaz.</span>
                        {(provv + prod) > 0 && <span style={{ fontSize: 13, color: MUTED }}>{fmt(provv + prod)}</span>}
                      </>
                    ) : (
                      p.deal_value_est && <span style={{ fontSize: 15, fontWeight: 500, color: CREAM }}>{fmt(parseFloat(p.deal_value_est))}</span>
                    )}
                  </div>
                </div>
                <ActivitySummary prospect={p} mobile/>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
