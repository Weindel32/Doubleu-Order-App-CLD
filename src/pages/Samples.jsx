import { askConfirm, showAlert } from '../components/ConfirmDialog.jsx'
import PageHeader from '../components/PageHeader.jsx'
import { useState, useEffect } from 'react'
import { MUTED, CREAM, FAINT, LINE, LINE_SOFT, LINE_STRONG, CHIP_BORDER, RAISED, SURFACE, ROW_HOVER, OVERLAY, SANS, SERIF, NUMS } from '../tokens.js'
import { s, btnStyle } from '../tokens.js'
import StatCard from '../components/StatCard.jsx'
import RowMenu from '../components/RowMenu.jsx'
import SampleModal, { emptyShipment, shipmentToForm } from '../components/SampleModal.jsx'
import { exportSamplesCSV } from '../utils/exportCSV.js'
import { buildSamplePdf, samplePdfName, documentLanguage } from '../utils/pdfSample.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import {
  fmtDate, euro, samplePieces, sampleCostValue, itemOutcome,
  sampleStats, recipientLabel, needsFollowUp, returnPending,
  shipmentNeedsRevision, shipmentOutcomeSummary, OUTCOMES, isGift, foreignCountryLabel, todayISO,
} from '../utils/samples.js'
import { PurposeBadge, OutcomeBadge, FollowUpBadge, GiftBadge, ReturnBadge, RevisionBadge } from '../components/SampleTimeline.jsx'

const th = { ...s.th, padding: '16px 12px' }
const td = { padding: '16px 12px', borderBottom: `1px solid ${LINE_SOFT}`, verticalAlign: 'middle' }
const segStyle = (active) => ({ height: 32, padding: '0 14px', borderRadius: 7, border: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 13, fontWeight: 500, background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED, whiteSpace: 'nowrap' })
const neutralChip = { display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 9px', borderRadius: 11, fontSize: 12, fontWeight: 500, color: MUTED, border: `1px solid ${CHIP_BORDER}` }
const rowHover = {
  onMouseEnter: e => { e.currentTarget.style.background = ROW_HOVER },
  onMouseLeave: e => { e.currentTarget.style.background = 'transparent' },
}

const VIEW_FILTERS = [
  { k: 'all',       label: 'Tutti' },
  { k: 'open',      label: 'In attesa' },
  { k: 'followup',  label: 'Da sollecitare' },
  { k: 'toreturn',  label: 'Da rientrare' },
  { k: 'revision',  label: 'Da rivedere' },
  { k: 'converted', label: 'Convertiti' },
]

export default function Samples({
  shipments, clients, prospects, orders,
  onUpsert, onDelete, onMarkReturned,
  initialDraft, onDraftConsumed,
}) {
  const [form,     setForm]     = useState(null)
  const [saving,   setSaving]   = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [search,   setSearch]   = useState('')
  const [filter,   setFilter]   = useState('all')
  const [year,     setYear]     = useState('all')

  // Arrivo da "+ Registra invio" su una scheda cliente o prospect:
  // il form si apre già intestato al destinatario giusto.
  useEffect(() => {
    if (!initialDraft) return
    setForm(initialDraft)
    onDraftConsumed && onDraftConsumed()
  }, [initialDraft])

  const list = shipments || []

  const years = [...new Set(list.map(sh => (sh.shipped_date || '').slice(0, 4)).filter(Boolean))].sort().reverse()

  const q = search.trim().toLowerCase()
  const filtered = list.filter(sh => {
    if (year !== 'all' && (sh.shipped_date || '').slice(0, 4) !== year) return false
    if (filter === 'open'      && !(sh.items || []).some(it => itemOutcome(it) === 'in_attesa')) return false
    if (filter === 'followup'  && !needsFollowUp(sh))  return false
    if (filter === 'toreturn'  && !returnPending(sh))  return false
    if (filter === 'revision'  && !shipmentNeedsRevision(sh)) return false
    if (filter === 'converted' && !(sh.items || []).some(it => itemOutcome(it) === 'ordine')) return false
    if (q) {
      const hay = [
        recipientLabel(sh, clients, prospects), sh.contact_name, sh.carrier, sh.tracking, sh.notes,
        ...(sh.items || []).flatMap(it => [it.sp, it.description, it.color, it.size]),
      ].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  }).sort((a, b) => (b.shipped_date || '').localeCompare(a.shipped_date || ''))

  const stats = sampleStats(year === 'all' ? list : list.filter(sh => (sh.shipped_date || '').slice(0, 4) === year))

  const handleSave = async () => {
    if (!form) return
    setSaving(true)
    await onUpsert(form)
    setSaving(false)
    setForm(null)
  }

  const handleDelete = async (sh) => {
    if (!(await askConfirm({ title: 'Eliminare la campionatura?', body: [`Invio del ${fmtDate(sh.shipped_date)} per ${recipientLabel(sh, clients, prospects)}. L'operazione non è reversibile.`], confirmLabel: 'Elimina', tone: 'danger' }))) return
    setDeleting(true)
    await onDelete(sh.id)
    setDeleting(false)
    setForm(null)
  }

  const docLang = (sh) => documentLanguage(sh, clients, prospects)

  // PDF vero (niente link del browser): condivisione su telefono, download sul computer
  const openSamplePDF = (sh, lang) => buildSamplePdf(sh, clients, prospects, lang)
    .then(b => shareOrDownload(b, samplePdfName(sh, clients, prospects, lang))).catch(e => { console.error('Bolla campioni:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })

  return (
    <div>
      <PageHeader label="Registro invii campioni · clienti e prospect" title="Campionature"
        actions={<>
          {filtered.length > 0 && (
            <button style={btnStyle(false)}
              onClick={() => exportSamplesCSV(filtered, clients, prospects)}>
              Esporta CSV
            </button>
          )}
          <button style={btnStyle(true)} onClick={() => setForm(emptyShipment())}>+ Registra invio</button>
        </>}/>

      {/* ── Fascia KPI: segue il filtro anno ── */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE, overflow: 'hidden', marginBottom: 28 }}>
        <StatCard bare divider label="Invii registrati" value={stats.count} sub={`${stats.pieces} pezzi`}/>
        <StatCard bare divider label="Investito" value={euro(stats.invested)}
          sub={stats.outstanding > 0 ? `${euro(stats.outstanding)} da rientrare` : 'Costo merce non rientrata + spedizioni'}/>
        <StatCard bare divider label="Regalato" value={euro(stats.gifted)}
          sub={stats.giftCount > 0 ? `${stats.giftCount} invii in omaggio` : 'Nessun omaggio registrato'}/>
        <StatCard bare divider label="Conversione"
          value={stats.conversion === null ? '—' : `${stats.conversion.toFixed(0)}%`}
          sub={stats.conversion === null ? 'Nessun esito ancora' : `${stats.converted} articoli convertiti`}/>
        <StatCard bare label="Da seguire" value={stats.toFollowUp + stats.overdue}
          sub={`${stats.toFollowUp} solleciti · ${stats.overdue} resi scaduti`}/>
      </section>

      {/* ── Segmento filtri + anno + ricerca ── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div role="tablist" aria-label="Filtro invii" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: 4, borderRadius: 10, background: SURFACE, border: `1px solid ${LINE}` }}>
          {VIEW_FILTERS.map(f => (
            <button key={f.k} role="tab" aria-selected={filter === f.k} onClick={() => setFilter(f.k)} style={segStyle(filter === f.k)}>
              {f.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 240px', minWidth: 0, justifyContent: 'flex-end' }}>
          <span style={{ fontSize: 12.5, color: FAINT, whiteSpace: 'nowrap', fontVariantNumeric: NUMS }}>{filtered.length} risultati</span>
          {years.length > 1 && (
            <select aria-label="Anno" style={{ ...s.input, width: 'auto', height: 40, fontSize: 13, cursor: 'pointer' }} value={year} onChange={e => setYear(e.target.value)}>
              <option value="all">Tutti gli anni</option>
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          )}
          <label className="du-field" style={{ flex: '0 1 300px', minWidth: 160, display: 'flex', alignItems: 'center', gap: 10, height: 40, padding: '0 14px', boxSizing: 'border-box', borderRadius: 10, background: s.input.background, border: `1px solid ${LINE}`, color: FAINT }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{ flexShrink: 0 }}><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
            <input className="du-bare" aria-label="Cerca campionature" placeholder="Cerca per cliente, codice DUSP, corriere…"
              value={search} onChange={e => setSearch(e.target.value)}
              style={{ flex: 1, minWidth: 0, background: 'none', border: 0, outline: 0, color: CREAM, font: 'inherit', fontSize: 13, padding: 0 }}/>
          </label>
        </div>
      </div>

      {/* ── Tabella ── */}
      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: MUTED }}>
          <div style={{ fontFamily: SERIF, fontSize: 24, color: CREAM }}>
            {list.length === 0 ? 'Nessuna campionatura registrata' : 'Nessun risultato per i filtri attivi'}
          </div>
          {list.length === 0 && (
            <div style={{ fontSize: 13, marginTop: 10 }}>
              Registra qui ogni invio di campioni: data, articoli e destinatario restano tracciati.
            </div>
          )}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE }}>
          <table style={{ ...s.table, tableLayout: 'fixed', minWidth: 940 }}>
            <colgroup>
              <col style={{ width: '32%' }}/>
              <col/>
              <col style={{ width: 70 }}/>
              <col style={{ width: 120 }}/>
              <col style={{ width: 56 }}/>
            </colgroup>
            <thead>
              <tr>
                <th style={{ ...th, paddingLeft: 20 }}>Destinatario</th>
                <th style={th}>Stato</th>
                <th style={{ ...th, textAlign: 'right' }}>Pezzi</th>
                <th style={{ ...th, textAlign: 'right' }}>Costo</th>
                <th style={th}/>
              </tr>
            </thead>
            <tbody>
              {filtered.map(sh => {
                const summary = shipmentOutcomeSummary(sh)
                const outcomeEntries = OUTCOMES.filter(o => summary.counts[o]).map(o => [o, summary.counts[o]])
                const followUp = needsFollowUp(sh)
                const name = recipientLabel(sh, clients, prospects)
                const country = foreignCountryLabel(sh, clients, prospects)
                // La lingua predefinita della bolla segue il paese del
                // destinatario; l'altra resta a un clic.
                const other = docLang(sh) === 'it' ? 'en' : 'it'
                const meta = [
                  sh.delivery_date ? `Inviato ${fmtDate(sh.shipped_date)} → consegnato ${fmtDate(sh.delivery_date)}` : `Inviato ${fmtDate(sh.shipped_date)}`,
                  sh.contact_name, sh.carrier, country,
                ].filter(Boolean).join(' · ')
                return (
                  <tr key={sh.id} onClick={() => setForm(shipmentToForm(sh))} style={{ cursor: 'pointer', transition: 'background 0.15s' }} {...rowHover}>
                    <td style={{ ...td, paddingLeft: 20 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span style={{ fontSize: 15, fontWeight: 500, color: CREAM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
                        {sh.prospect_id && <span style={{ ...neutralChip, flexShrink: 0 }}>prospect</span>}
                      </div>
                      <div style={{ fontSize: 12.5, color: FAINT, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: NUMS }} title={meta}>{meta}</div>
                    </td>
                    <td style={td}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <PurposeBadge purpose={sh.purpose}/>
                        {isGift(sh) && <GiftBadge/>}
                        {outcomeEntries.map(([outcome, count]) => (
                          <OutcomeBadge key={outcome} outcome={outcome} count={count}/>
                        ))}
                        <ReturnBadge sh={sh}/>
                        {followUp && <FollowUpBadge/>}
                        {shipmentNeedsRevision(sh) && <RevisionBadge/>}
                      </div>
                    </td>
                    <td style={{ ...td, textAlign: 'right', fontSize: 14, color: CREAM, fontVariantNumeric: NUMS }}>{samplePieces(sh)}</td>
                    <td style={{ ...td, textAlign: 'right', fontSize: 14, fontWeight: 500, color: CREAM, whiteSpace: 'nowrap', fontVariantNumeric: NUMS }}>{euro(sampleCostValue(sh), 2)}</td>
                    <td style={{ ...td, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'inline-block' }}>
                        <RowMenu label={`Azioni ${name}`} items={[
                          { label: 'Apri', onClick: () => setForm(shipmentToForm(sh)) },
                          { label: 'Bolla campioni', onClick: () => openSamplePDF(sh) },
                          { label: other === 'en' ? 'Bolla in inglese' : 'Bolla in italiano', onClick: () => openSamplePDF(sh, other) },
                          // Rientro completo in un clic; i rientri parziali si
                          // segnano articolo per articolo dentro l'invio.
                          ...(onMarkReturned && returnPending(sh) ? [{ label: 'Segna rientrato', onClick: async () => {
                            const n = (sh.items || []).length
                            const ok = await askConfirm({
                              title: 'Campioni rientrati?',
                              body: [`${name}: segno come rientrat${n === 1 ? 'o l\'articolo' : `i tutti gli ${n} articoli`}, con data di oggi.`,
                                'Se è rientrata solo una parte, apri l\'invio e spunta i singoli articoli.'],
                              confirmLabel: 'Segna rientrato', tone: 'green',
                            })
                            if (ok) onMarkReturned(sh.id, todayISO())
                          } }] : []),
                          { section: ' ' },
                          { label: 'Elimina…', danger: true, disabled: deleting, onClick: () => handleDelete(sh) },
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

      {/* Modal */}
      {form && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: OVERLAY, zIndex: 600,
          display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '32px 20px', overflowY: 'auto' }}
          onClick={() => setForm(null)}>
          <div role="dialog" aria-label={form.id ? 'Modifica campionatura' : 'Registra invio campioni'}
            style={{ background: RAISED, border: `1px solid ${LINE_STRONG}`, borderRadius: 14, width: '100%', maxWidth: 900 }}
            onClick={e => e.stopPropagation()}>
            <SampleModal form={form} setForm={setForm} clients={clients} prospects={prospects} orders={orders}
              onSave={handleSave} onCancel={() => setForm(null)} saving={saving}
              title={form.id ? 'Modifica campionatura' : 'Registra invio campioni'}/>
          </div>
        </div>
      )}
    </div>
  )
}
