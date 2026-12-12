import { useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import { MUTED, CREAM, BORDER, LOSS_REASONS, ALERT, OVERLAY, RAISED, LINE_STRONG, LINE, LINE_SOFT, FAINT, SANS, SERIF, NUMS, SURFACE, SURFACE_2, ROW_HOVER } from '../tokens.js'
import { s, btnStyle, chipStyle } from '../tokens.js'
import RowMenu from '../components/RowMenu.jsx'
import { orderTotal } from '../utils/helpers.js'
import { buildQuotePdf, quotePdfName } from '../utils/pdfQuote.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import NegotiationModal from '../components/NegotiationModal.jsx'
import { showAlert } from '../components/ConfirmDialog.jsx'
import { stageOf } from '../utils/negotiation.js'


// ── Modale: scegli il motivo per cui il preventivo è andato perso ──
function LostReasonModal({ quote, onConfirm, onClose }) {
  const [reason, setReason] = useState('')
  const [customReason, setCustomReason] = useState('')

  const finalReason = reason === 'Altro' ? (customReason.trim() || 'Altro') : reason
  const canConfirm = reason && (reason !== 'Altro' || customReason.trim())

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: OVERLAY, zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: RAISED, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 28, width: 440, maxWidth: '100%', boxShadow: '0 12px 48px rgba(0,0,0,0.5)' }}>
        <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 24, color: CREAM, marginBottom: 4 }}>Preventivo non convertito</div>
        <div style={{ whiteSpace: 'nowrap', fontSize: 11, color: MUTED, marginBottom: 20 }}>{quote.client} · {quote.id}</div>
        <div style={{ fontSize: 11, letterSpacing: 2, color: FAINT, textTransform: 'uppercase', marginBottom: 12 }}>Motivo della perdita</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {LOSS_REASONS.map(r => (
            <button key={r} onClick={() => setReason(r)} style={{
              padding: '8px 14px', borderRadius: 8, cursor: 'pointer',
              fontSize: 13,
              border: `1px solid ${reason === r ? LINE_STRONG : BORDER}`,
              background: reason === r ? SURFACE_2 : 'transparent',
              color: reason === r ? CREAM : MUTED,
              fontFamily: SANS,
            }}>{r}</button>
          ))}
        </div>
        {reason === 'Altro' && (
          <input autoFocus style={{ ...s.input, marginBottom: 16 }} value={customReason} onChange={e => setCustomReason(e.target.value)} placeholder="Specifica il motivo..."/>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button style={btnStyle(false)} onClick={onClose}>Annulla</button>
          <button
            style={{ ...btnStyle(true), opacity: canConfirm ? 1 : 0.4, cursor: canConfirm ? 'pointer' : 'not-allowed' }}
            onClick={() => canConfirm && onConfirm(finalReason)}
          >Segna come Perso</button>
        </div>
      </div>
    </div>
  )
}

// ── Modale: metti in standby, con motivo libero e facoltativo ──────
// A differenza del "Perso", qui non ci sono categorie predefinite: ogni
// standby è legato a una situazione specifica del club (vincolo di
// contratto, stagionalità...), non a una causa ricorrente.
function StandbyModal({ quote, onConfirm, onClose }) {
  const [reason, setReason] = useState('')

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: OVERLAY, zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: RAISED, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 28, width: 440, maxWidth: '100%', boxShadow: '0 12px 48px rgba(0,0,0,0.5)' }}>
        <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 24, color: CREAM, marginBottom: 4 }}>Metti in Standby</div>
        <div style={{ whiteSpace: 'nowrap', fontSize: 11, color: MUTED, marginBottom: 20 }}>{quote.client} · {quote.id}</div>
        <div style={{ fontSize: 11, letterSpacing: 2, color: FAINT, textTransform: 'uppercase', marginBottom: 12 }}>Perché? (facoltativo)</div>
        <textarea autoFocus rows={3} style={{ ...s.input, resize: 'vertical', marginBottom: 20 }} value={reason} onChange={e => setReason(e.target.value)}
          placeholder="Es. club vincolato da contratto in corso con l'attuale fornitore..."/>
        <div style={{ fontSize: 11, color: MUTED, marginBottom: 20 }}>
          Il preventivo resta come riferimento — data e storico invariati — ma esce dalla lista "Preventivi in Attesa" della Dashboard finché non lo riattivi.
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button style={btnStyle(false)} onClick={onClose}>Annulla</button>
          <button style={btnStyle(true)} onClick={() => onConfirm(reason.trim())}>Metti in Standby</button>
        </div>
      </div>
    </div>
  )
}

export default function Quotes({ orders, setView, setEditOrder, onDelete, onConvertToOrder, onMarkLost, onRestoreQuote, onMarkStandby, onRestoreFromStandby, onSaveNegotiation }) {
  const [negModal, setNegModal] = useState(null)              // preventivo di cui si apre la trattativa
  const [search, setSearch]   = useState('')
  const [sortBy, setSortBy]   = useState('date')
  const [sortDir, setSortDir] = useState('desc')
  const [tab, setTab]         = useState('attivi')          // 'attivi' | 'standby' | 'persi'
  const [lostModal, setLostModal] = useState(null)          // quote in attesa di motivo
  const [standbyModal, setStandbyModal] = useState(null)    // quote in attesa di motivo standby

  const allQuotes = orders.filter(o => o.status === 'PREVENTIVO')
  const activeQuotes  = allQuotes.filter(o => !o.lost && !o.standby)
  const standbyQuotes = allQuotes.filter(o => !o.lost && o.standby)
  const lostQuotes    = allQuotes.filter(o => o.lost)
  const quotes = tab === 'persi' ? lostQuotes : tab === 'standby' ? standbyQuotes : activeQuotes

  const handleSort = (col) => {
    if (sortBy === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortBy(col); setSortDir('desc') }
  }
  const sortIcon = (col) => sortBy === col ? (sortDir === 'asc' ? '↑' : '↓') : '↕'

  const filtered = quotes
    .filter(o => !search || o.client.toLowerCase().includes(search.toLowerCase()) || o.id.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      let av, bv
      if (sortBy === 'client')  { av = a.client || ''; bv = b.client || '' }
      else if (sortBy === 'date')  { av = a.date || ''; bv = b.date || '' }
      else if (sortBy === 'total') { av = orderTotal(a); bv = orderTotal(b) }
      else { av = a.date || ''; bv = b.date || '' }
      if (av < bv) return sortDir === 'asc' ? -1 : 1
      if (av > bv) return sortDir === 'asc' ? 1 : -1
      return 0
    })

  // PDF vero (niente link del browser): foglio di condivisione su telefono, download sul computer
  const openPDF = (order) => buildQuotePdf(order).then(b => shareOrDownload(b, quotePdfName(order)))
    .catch(e => { console.error('Preventivo PDF:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) })

  const thStyle = (col) => ({
    ...s.th, padding: '16px 12px', borderBottom: 'none', cursor: 'pointer', userSelect: 'none',
    color: sortBy === col ? CREAM : FAINT,
  })
  const th = { ...s.th, padding: '16px 12px', borderBottom: 'none' }
  const td = { padding: '18px 12px', verticalAlign: 'middle', fontVariantNumeric: NUMS }

  const isLostTab = tab === 'persi'
  const isStandbyTab = tab === 'standby'
  const edit = (o) => { setEditOrder(o); setView('newQuote') }
  const eur2 = (n) => `${n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

  // Segmento Attivi / Standby / Persi (DESIGN §5 «Filtri»)
  const segBtn = (key, label, count) => {
    const active = tab === key
    return (
      <button key={key} role="tab" aria-selected={active} onClick={() => setTab(key)} style={{
        height: 32, padding: '0 14px', borderRadius: 7, border: 0, fontFamily: SANS, fontSize: 13, fontWeight: 500,
        background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED,
      }}>{label} <span style={{ color: FAINT, fontVariantNumeric: NUMS }}>{count}</span></button>
    )
  }

  // Una sola azione a vista per riga, le altre nel menu «⋯»
  const rowActions = (o) => {
    if (isLostTab) return {
      main: { label: 'Ripristina', onClick: () => onRestoreQuote(o.id) },
      menu: [
        { label: 'PDF', onClick: () => openPDF(o) },
        { section: ' ' },
        { label: 'Elimina', danger: true, title: 'Elimina definitivamente', onClick: () => onDelete(o.id) },
      ],
    }
    if (isStandbyTab) return {
      main: { label: 'Modifica', onClick: () => edit(o) },
      menu: [
        { label: 'PDF', onClick: () => openPDF(o) },
        { label: 'Riattiva', onClick: () => onRestoreFromStandby(o.id) },
        { label: 'Perso', title: 'Il preventivo non è diventato ordine', onClick: () => setLostModal(o) },
        { section: ' ' },
        { label: 'Elimina', danger: true, title: 'Elimina definitivamente', onClick: () => onDelete(o.id) },
      ],
    }
    return {
      main: { label: 'Modifica', onClick: () => edit(o) },
      menu: [
        { label: 'PDF', onClick: () => openPDF(o) },
        { label: 'Trattativa', title: 'Stato della trattativa e condizioni concordate', onClick: () => setNegModal(o) },
        { label: 'Trasforma in ordine', onClick: () => onConvertToOrder(o) },
        { label: 'Standby', title: 'In attesa per un fattore esterno, non ora', onClick: () => setStandbyModal(o) },
        { label: 'Perso', title: 'Il preventivo non è diventato ordine', onClick: () => setLostModal(o) },
        { section: ' ' },
        { label: 'Elimina', danger: true, title: 'Elimina definitivamente', onClick: () => onDelete(o.id) },
      ],
    }
  }

  return (
    <div>
      <PageHeader title="Preventivi"
        label={`${activeQuotes.length} attiv${activeQuotes.length === 1 ? 'o' : 'i'} · ${standbyQuotes.length} standby · ${lostQuotes.length} pers${lostQuotes.length === 1 ? 'o' : 'i'}`}/>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div role="tablist" aria-label="Stato preventivo" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: 4, borderRadius: 10, background: SURFACE, border: `1px solid ${LINE}` }}>
          {segBtn('attivi', 'Attivi', activeQuotes.length)}
          {segBtn('standby', 'Standby', standbyQuotes.length)}
          {segBtn('persi', 'Persi', lostQuotes.length)}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '0 1 380px', justifyContent: 'flex-end' }}>
          <span style={{ fontSize: 12.5, color: FAINT, whiteSpace: 'nowrap', fontVariantNumeric: NUMS }}>{filtered.length} risultati</span>
          <label className="du-field" style={{ flex: '0 1 300px', minWidth: 180, display: 'flex', alignItems: 'center', gap: 10, height: 40, padding: '0 14px', boxSizing: 'border-box', borderRadius: 10, background: SURFACE_2, border: `1px solid ${LINE}`, color: FAINT }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{ flexShrink: 0 }}><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
            <input className="du-bare" aria-label="Cerca preventivi" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca per cliente o codice..."
              style={{ flex: 1, minWidth: 0, background: 'none', border: 0, outline: 0, color: CREAM, font: 'inherit', fontSize: 13, padding: 0 }}/>
          </label>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '80px 0', color: MUTED }}>
          <div style={{ fontFamily: SERIF, fontSize: 28, marginBottom: 12, color: CREAM }}>
            {isLostTab
              ? (lostQuotes.length === 0 ? 'Nessun preventivo perso' : 'Nessun risultato')
              : isStandbyTab
              ? (standbyQuotes.length === 0 ? 'Nessun preventivo in standby' : 'Nessun risultato')
              : (activeQuotes.length === 0 ? 'Nessun preventivo ancora' : 'Nessun risultato')}
          </div>
          {tab === 'attivi' && activeQuotes.length === 0 && (
            <button style={btnStyle(true)}
              onClick={() => { setEditOrder(null); setView('newQuote') }}>+ Crea Primo Preventivo</button>
          )}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE }}>
        <table style={{ ...s.table, minWidth: 880 }}>
          <thead>
            <tr>
              <th style={{ ...th, padding: '16px 20px', whiteSpace: 'nowrap' }}>
                <span style={{ cursor: 'pointer', color: sortBy === 'client' ? CREAM : FAINT }} onClick={() => handleSort('client')}>Cliente {sortIcon('client')}</span>
                <span style={{ color: FAINT }}> · </span>
                <span style={{ cursor: 'pointer', color: sortBy === 'date' ? CREAM : FAINT }} onClick={() => handleSort('date')}>Data {sortIcon('date')}</span>
              </th>
              <th style={th}>{isLostTab ? 'Motivo perdita' : 'Stato trattativa'}</th>
              <th style={{ ...th, textAlign: 'right' }}>Articoli</th>
              <th style={th}>Pricing</th>
              <th style={{ ...thStyle('total'), textAlign: 'right' }} onClick={() => handleSort('total')}>Totale {sortIcon('total')}</th>
              <th style={{ ...th, padding: '16px 20px' }}><span style={{ position: 'absolute', left: -9999 }}>Azioni</span></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(o => {
              const tot     = orderTotal(o)
              const artCount = (o.kits || []).flatMap(k => k.articles || []).length
              const pricingLabel = o.pricingMode === 'kit'
                ? `Kit × ${o.kitQuantity || '?'}`
                : 'Singolo'
              const act = rowActions(o)
              return (
                <tr key={o.id} style={{ borderTop: `1px solid ${LINE_SOFT}` }}
                  onMouseEnter={e => e.currentTarget.style.background = ROW_HOVER}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <td style={{ ...td, padding: '18px 20px' }}>
                    <button onClick={() => edit(o)} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', color: CREAM, fontFamily: SANS, fontSize: 15, fontWeight: 500 }}>{o.client}</button>
                    <div style={{ fontSize: 12.5, color: FAINT, marginTop: 3, whiteSpace: 'nowrap' }}>{o.id} · {o.date || '—'}</div>
                  </td>
                  <td style={td}>
                    {isLostTab ? (
                      <>
                        <span style={chipStyle(ALERT)}>{o.lostReason || 'Non specificato'}</span>
                        {o.lostDate && <div style={{ fontSize: 12.5, color: FAINT, marginTop: 6 }}>{o.lostDate}</div>}
                        {/* Perso dopo uno standby: il motivo dello standby resta come storico */}
                        {o.standby && <div style={{ fontSize: 12.5, color: FAINT, marginTop: 4, maxWidth: 260 }}>Era in standby{o.standbyReason ? `: ${o.standbyReason}` : ''}</div>}
                      </>
                    ) : (() => { const st = stageOf(o.negotiation); return (
                      <>
                        <button title="Stato della trattativa" onClick={() => setNegModal(o)} style={{ ...chipStyle(st.color), cursor: 'pointer', backgroundColor: 'transparent' }}>{st.label}</button>
                        {isStandbyTab && (
                          <div style={{ fontSize: 12.5, color: FAINT, marginTop: 6, maxWidth: 260 }}>
                            {o.standbyReason || <span style={{ fontStyle: 'italic' }}>Nessun motivo indicato</span>}
                          </div>
                        )}
                      </>
                    ) })()}
                  </td>
                  <td style={{ ...td, textAlign: 'right', fontSize: 14, color: CREAM }}>{artCount}</td>
                  <td style={{ ...td, fontSize: 13, color: MUTED, whiteSpace: 'nowrap' }}>{pricingLabel}</td>
                  <td style={{ ...td, textAlign: 'right', fontFamily: SERIF, fontSize: 20, color: CREAM, whiteSpace: 'nowrap' }}>
                    {tot > 0 ? eur2(tot) : <span style={{ color: FAINT, fontSize: 13, fontFamily: SANS }}>—</span>}
                  </td>
                  <td style={{ ...td, padding: '18px 20px' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end' }}>
                      <button style={{ ...btnStyle(false), minHeight: 34, height: 34, padding: '0 14px' }} onClick={act.main.onClick}>{act.main.label}</button>
                      <RowMenu items={act.menu} label="Azioni preventivo"/>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      )}

      {lostModal && (
        <LostReasonModal
          quote={lostModal}
          onClose={() => setLostModal(null)}
          onConfirm={(reason) => { onMarkLost(lostModal.id, reason); setLostModal(null) }}
        />
      )}

      {negModal && (
        <NegotiationModal quote={negModal} onClose={() => setNegModal(null)}
          onSave={(neg) => onSaveNegotiation(negModal.id, neg)}/>
      )}

      {standbyModal && (
        <StandbyModal
          quote={standbyModal}
          onClose={() => setStandbyModal(null)}
          onConfirm={(reason) => { onMarkStandby(standbyModal.id, reason); setStandbyModal(null) }}
        />
      )}
    </div>
  )
}
