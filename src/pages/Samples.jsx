import { askConfirm, showAlert } from '../components/ConfirmDialog.jsx'
import { useState, useEffect } from 'react'
import { GOLD, MUTED, CREAM, CLAY, BORDER, GREEN, CLAY_TEXT, GREEN_TEXT } from '../tokens.js'
import { s, btnStyle, btnGoldStyle } from '../tokens.js'
import StatCard from '../components/StatCard.jsx'
import SampleModal, { emptyShipment, shipmentToForm } from '../components/SampleModal.jsx'
import { exportSamplesCSV } from '../utils/exportCSV.js'
import { buildSamplePdf, samplePdfName, documentLanguage } from '../utils/pdfSample.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import {
  fmtDate, euro, samplePieces, sampleCostValue, itemOutcome,
  sampleStats, recipientLabel, needsFollowUp, returnPending,
  shipmentNeedsRevision, shipmentOutcomeSummary, OUTCOMES, isGift, foreignCountryLabel, todayISO,
} from '../utils/samples.js'
import { PurposeBadge, OutcomeBadge, FollowUpBadge, GiftBadge, ReturnBadge } from '../components/SampleTimeline.jsx'

const inp = { ...s.input, fontSize: 13 }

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={s.pageTitle}>Campionature</div>
          <div style={s.pageSub}>Registro invii campioni · clienti e prospect</div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          {filtered.length > 0 && (
            <button style={{ ...btnStyle(false) }}
              onClick={() => exportSamplesCSV(filtered, clients, prospects)}>
              Esporta CSV
            </button>
          )}
          <button style={btnGoldStyle} onClick={() => setForm(emptyShipment())}>+ Registra Invio</button>
        </div>
      </div>

      {/* Cinque riquadri: a larghezze fisse si schiacciavano, così
          vanno a capo da soli quando la finestra si stringe. */}
      <div style={{ ...s.grid4, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <StatCard label="Invii Registrati" value={stats.count} sub={`${stats.pieces} pezzi`}/>
        <StatCard label="Investito"        value={euro(stats.invested)} accent
          sub={stats.outstanding > 0 ? `${euro(stats.outstanding)} da rientrare` : 'Costo merce non rientrata + spedizioni'}/>
        <StatCard label="Regalato" value={euro(stats.gifted)}
          sub={stats.giftCount > 0 ? `${stats.giftCount} invii in omaggio` : 'Nessun omaggio registrato'}/>
        <StatCard label="Conversione"
          value={stats.conversion === null ? '—' : `${stats.conversion.toFixed(0)}%`}
          sub={stats.conversion === null ? 'Nessun esito ancora' : `${stats.converted} articoli convertiti`}/>
        <StatCard label="Da Seguire" value={stats.toFollowUp + stats.overdue}
          sub={`${stats.toFollowUp} solleciti · ${stats.overdue} resi scaduti`}/>
      </div>

      <div style={s.divider}/>

      {/* Filtri */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <input style={{ ...inp, maxWidth: 280, flex: '1 1 200px' }}
          placeholder="Cerca per cliente, codice DUSP, corriere…"
          value={search} onChange={e => setSearch(e.target.value)}/>

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {VIEW_FILTERS.map(f => (
            <button key={f.k} onClick={() => setFilter(f.k)}
              style={{ padding: '6px 13px', borderRadius: 3, fontSize: 11, letterSpacing: 1.5, cursor: 'pointer',
                border: `1px solid ${filter === f.k ? GOLD : BORDER}`,
                background: filter === f.k ? 'rgba(184,150,90,0.17)' : 'transparent',
                color: filter === f.k ? GOLD : MUTED }}>
              {f.label}
            </button>
          ))}
        </div>

        {years.length > 1 && (
          <select style={{ ...inp, width: 'auto', cursor: 'pointer' }} value={year} onChange={e => setYear(e.target.value)}>
            <option value="all">Tutti gli anni</option>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
      </div>

      {/* Elenco */}
      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: MUTED }}>
          <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 24 }}>
            {list.length === 0 ? 'Nessuna campionatura registrata' : 'Nessun risultato per i filtri attivi'}
          </div>
          {list.length === 0 && (
            <div style={{ fontSize: 12, marginTop: 10 }}>
              Registra qui ogni invio di campioni: data, articoli e destinatario restano tracciati.
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {filtered.map(sh => {
            const summary = shipmentOutcomeSummary(sh)
            const outcomeEntries = OUTCOMES.filter(o => summary.counts[o]).map(o => [o, summary.counts[o]])
            const followUp = needsFollowUp(sh)
            return (
            <div key={sh.id} className="du-card"
              style={{ padding: '24px 30px', background: 'rgba(255,255,255,0.05)',
                border: `1px solid ${BORDER}`, borderLeft: `3px solid ${GOLD}`, borderRadius: 10,
                display: 'flex', alignItems: 'center', gap: 36, flexWrap: 'wrap' }}>

              {/* Destinatario, motivo, esito e follow-up: tutto lo stato
                  rilevante si vede già dalla lista, senza aprire l'invio. */}
              <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 21, color: CREAM, letterSpacing: 0.5 }}>
                    {recipientLabel(sh, clients, prospects)}
                  </span>
                  {sh.prospect_id && (
                    <span style={{ fontSize: 11, letterSpacing: 1.5, color: '#8fbcf0' }}>PROSPECT</span>
                  )}
                  {shipmentNeedsRevision(sh) && (
                    <span style={{ fontSize: 11, letterSpacing: 1, color: '#f0d47e' }}>✎ DA RIVEDERE</span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 9 }}>
                  <PurposeBadge purpose={sh.purpose}/>
                  {isGift(sh) && <GiftBadge/>}
                  {outcomeEntries.map(([outcome, count]) => (
                    <OutcomeBadge key={outcome} outcome={outcome} count={count}/>
                  ))}
                  <ReturnBadge sh={sh}/>
                  {followUp && <FollowUpBadge/>}
                </div>

                <div style={{ fontSize: 13, color: MUTED, marginTop: 9 }}>
                  {[
                    sh.delivery_date ? `Inviato ${fmtDate(sh.shipped_date)} → consegnato ${fmtDate(sh.delivery_date)}` : `Inviato ${fmtDate(sh.shipped_date)}`,
                    sh.contact_name, sh.carrier,
                  ].filter(Boolean).join('  ·  ')}
                  {foreignCountryLabel(sh, clients, prospects) && (
                    <span style={{ color: '#8fbcf0' }}>
                      {'  ·  '}{foreignCountryLabel(sh, clients, prospects)}
                    </span>
                  )}
                </div>
              </div>

              {/* Pezzi */}
              <div style={{ textAlign: 'right', flexShrink: 0, width: 80 }}>
                <div style={{ fontSize: 11, color: MUTED, letterSpacing: 2, marginBottom: 3 }}>PEZZI</div>
                <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 20, color: CREAM }}>{samplePieces(sh)}</div>
              </div>

              {/* Valore */}
              <div style={{ textAlign: 'right', flexShrink: 0, width: 120 }}>
                <div style={{ fontSize: 11, color: MUTED, letterSpacing: 2, marginBottom: 3 }}>COSTO</div>
                <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 20, color: GOLD }}>
                  {euro(sampleCostValue(sh), 2)}
                </div>
              </div>

              {/* Azioni */}
              <div style={{ display: 'flex', gap: 10, flexShrink: 0, marginLeft: 'auto' }}>
                {/* La lingua predefinita segue il paese del destinatario;
                    l'altra resta a un clic per i casi fuori anagrafica. */}
                <div style={{ display: 'flex' }}>
                  <button style={{ ...btnStyle(false), padding: '7px 16px', fontSize: 11, borderRadius: '3px 0 0 3px' }}
                    onClick={() => openSamplePDF(sh)}>
                    Bolla Campioni
                  </button>
                  <button title={docLang(sh) === 'it' ? 'Stampa in inglese' : 'Stampa in italiano'}
                    style={{ ...btnStyle(false), padding: '7px 10px', fontSize: 11, borderRadius: '0 3px 3px 0',
                      marginLeft: 1, letterSpacing: 1, color: GOLD }}
                    onClick={() => openSamplePDF(sh, docLang(sh) === 'it' ? 'en' : 'it')}>
                    {docLang(sh) === 'it' ? 'EN' : 'IT'}
                  </button>
                </div>
                {/* Rientro completo in un clic; i rientri parziali si segnano
                    articolo per articolo dentro l'invio. */}
                {onMarkReturned && returnPending(sh) && (
                  <button style={{ padding: '7px 14px', fontSize: 11, letterSpacing: 1.5, cursor: 'pointer', borderRadius: 3, textTransform: 'uppercase',
                    background: 'transparent', border: `1px solid ${GREEN}`, color: GREEN_TEXT }}
                    onClick={async () => {
                      const n = (sh.items || []).length
                      const ok = await askConfirm({
                        title: 'Campioni rientrati?',
                        body: [`${recipientLabel(sh, clients, prospects)}: segno come rientrat${n === 1 ? 'o l\'articolo' : `i tutti gli ${n} articoli`}, con data di oggi.`,
                          'Se è rientrata solo una parte, apri l\'invio e spunta i singoli articoli.'],
                        confirmLabel: 'Segna rientrato', tone: 'green',
                      })
                      if (ok) onMarkReturned(sh.id, todayISO())
                    }}>
                    Segna rientrato
                  </button>
                )}
                <button style={{ ...btnGoldStyle, padding: '7px 18px', fontSize: 11 }}
                  onClick={() => setForm(shipmentToForm(sh))}>
                  Apri
                </button>
                <button disabled={deleting}
                  style={{ padding: '7px 16px', fontSize: 11, letterSpacing: 1.5, cursor: 'pointer', borderRadius: 3,
                    background: 'transparent', border: '1px solid rgba(196,98,58,0.45)', color: CLAY_TEXT }}
                  onClick={() => handleDelete(sh)}>
                  Elimina
                </button>
              </div>
            </div>
          )})}
        </div>
      )}

      {/* Modal */}
      {form && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 600,
          display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '32px 20px', overflowY: 'auto' }}
          onClick={() => setForm(null)}>
          <div style={{ background: '#1e2d50', border: `1px solid ${BORDER}`, borderRadius: 14, width: '100%', maxWidth: 900 }}
            onClick={e => e.stopPropagation()}>
            <SampleModal form={form} setForm={setForm} clients={clients} prospects={prospects} orders={orders}
              onSave={handleSave} onCancel={() => setForm(null)} saving={saving}
              title={form.id ? 'Modifica Campionatura' : 'Registra Invio Campioni'}/>
          </div>
        </div>
      )}
    </div>
  )
}
