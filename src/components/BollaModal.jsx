import { useState } from 'react'
import { CREAM, GOLD, INK, MUTED, CLAY, GREEN, BORDER, CLAY_TEXT, GREEN_TEXT, OVERLAY, RAISED, LINE, LINE_STRONG, SURFACE_2, SANS } from '../tokens.js'
import { getAllArticles, artPieceCount } from '../utils/helpers.js'
import { buildDeliveryPdf, deliveryPdfName } from '../utils/pdfDelivery.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { recordDelivery, removeDelivery, quickUpdateStatus, setDeliveryInfo } from '../lib/dataService.js'
import DeliveryInfo, { DeliveryFields, hasInfo } from './DeliveryInfo.jsx'
import { showAlert, askConfirm } from './ConfirmDialog.jsx'
import DatePicker, { toItalianDate } from './DatePicker.jsx'
import { todayISO } from '../utils/samples.js'

// Registra spedizione. Salva sull'ordine la spedizione (data + articoli, via
// record_delivery), segna spediti quegli articoli e, se richiesto, scarica la
// sua bolla. Lo stato segue da solo: Confermato / In produzione diventa
// Consegna parziale; quando non resta nulla da spedire propone Consegnato.
// La volta dopo si propongono solo gli articoli rimasti; ogni spedizione fatta
// si può riscaricare identica o annullare se registrata per errore.
//
//   <BollaModal order={order} onClose={…} onOrderUpdate={nuovoOrdine => …} />

const isUuid = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ''))
const short = (date) => (date || '').slice(0, 5)

// Ordine con il segno "spedito" aggiornato sugli articoli indicati
const withDelivered = (order, ids, value) => ({
  ...order,
  kits: (order.kits || []).map(k => ({ ...k, articles: (k.articles || []).map(a => ids.includes(a.id) ? { ...a, delivered: value } : a) })),
})

// Stati in cui la merce non è ancora partita: la prima spedizione li porta a Consegna parziale
const BEFORE_SHIPPING = ['CONFERMATO', 'IN PRODUZIONE']

const pdfError = (e) => { console.error('Bolla:', e); showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] }) }

export default function BollaModal({ order: initialOrder, onClose, onOrderUpdate }) {
  const [order, setOrder] = useState(initialOrder)
  const allArticles = getAllArticles(order)
  const deliveries = order.deliveries || []
  // Data della spedizione in cui è partito ciascun articolo (l'ultima, se più d'una)
  const shippedOn = {}
  for (const d of deliveries) for (const id of d.articles || []) shippedOn[id] = d.date
  // Si propongono solo gli articoli ancora da spedire
  const [selected, setSelected] = useState(() => new Set(allArticles.map((a, i) => a.delivered ? null : i).filter(i => i !== null)))
  // Ogni spedizione parziale ha la sua data: si parte da oggi, modificabile
  const [shipISO, setShipISO] = useState(todayISO())
  const [busy, setBusy] = useState(false)
  const [withPdf, setWithPdf] = useState(true)
  // Corriere, tracking, colli: facoltativi, si possono aggiungere anche dopo
  const [info, setInfo] = useState({ courier: '', tracking: '', packages: '' })
  const [showShipped, setShowShipped] = useState(false)

  // Registrabile solo un ordine già salvato, con articoli salvati (id del database)
  const savedOrder = order.id && order.id !== 'DU-NEW'
  const picked = allArticles.filter((_, i) => selected.has(i))
  const unsaved = picked.some(a => !isUuid(a.id))
  const canRecord = savedOrder && !unsaved

  const update = (next) => { setOrder(next); onOrderUpdate?.(next) }

  const toggle = (idx) => setSelected(prev => {
    const next = new Set(prev)
    next.has(idx) ? next.delete(idx) : next.add(idx)
    return next
  })

  // Indici degli articoli ancora da spedire e di quelli già partiti
  const toShipIdx = allArticles.map((a, i) => a.delivered ? null : i).filter(i => i !== null)
  const shippedIdx = allArticles.map((a, i) => a.delivered ? i : null).filter(i => i !== null)
  const allToShipSelected = toShipIdx.length > 0 && toShipIdx.every(i => selected.has(i))
  const toggleAll = () => setSelected(prev => {
    const next = new Set(prev)
    toShipIdx.forEach(i => allToShipSelected ? next.delete(i) : next.add(i))
    return next
  })
  const pieces = (idx) => idx.reduce((s, i) => s + artPieceCount(allArticles[i]), 0)

  const generate = async () => {
    const date = toItalianDate(shipISO)
    if (!canRecord) {
      // Ordine o articoli non ancora salvati: solo il PDF, niente registro
      buildDeliveryPdf(order, picked, date).then(b => shareOrDownload(b, deliveryPdfName(order))).catch(pdfError)
      onClose()
      return
    }
    // Articoli già partiti: si rispediscono solo di proposito (rinvio), mai per una doppia registrazione
    const again = picked.filter(a => a.delivered)
    if (again.length) {
      const ok = await askConfirm({
        title: again.length === picked.length ? 'Articoli già spediti' : `${again.length} articol${again.length === 1 ? 'o già spedito' : 'i già spediti'}`,
        body: ['Risultano già partiti:'],
        list: again.map(a => `${a.description || '—'}${a.color ? ' · ' + a.color : ''} — ${shippedOn[a.id] ? `spedito il ${shippedOn[a.id]}` : 'già segnato spedito'}`),
        warning: 'Registrali di nuovo solo se è un rinvio. Se la spedizione è già in «Spedizioni già registrate», non serve rifarla.',
        confirmLabel: 'È un rinvio, registra', cancelLabel: 'Indietro',
      })
      if (!ok) return
    }
    setBusy(true)
    const ids = picked.map(a => a.id)
    const list = await recordDelivery(order.id, date, ids)
    if (!list) { setBusy(false); showAlert({ title: 'Spedizione non registrata', body: ['Controlla la connessione e riprova.'] }); return }
    let next = { ...withDelivered(order, ids, true), deliveries: list, shippedDate: order.shippedDate || date }
    // La spedizione appena aggiunta è l'ultima del registro
    const added = list[list.length - 1]
    if (added && hasInfo(info)) {
      const withInfo = await setDeliveryInfo(order.id, added.id, info)
      if (withInfo) next = { ...next, deliveries: withInfo }
      else showAlert({ title: 'Corriere e colli non salvati', body: ['La spedizione è registrata: aggiungili dalla lista spedizioni.'] })
    }
    update(next)
    if (withPdf) buildDeliveryPdf(next, picked, date, info).then(b => shareOrDownload(b, deliveryPdfName(next))).catch(pdfError)

    const allShipped = getAllArticles(next).every(a => a.delivered)
    if (!allShipped && BEFORE_SHIPPING.includes(next.status)) {
      // Prima spedizione di un ordine non ancora partito: diventa consegna parziale
      if (await quickUpdateStatus(next.id, 'CONSEGNA PARZIALE')) { next = { ...next, status: 'CONSEGNA PARZIALE' }; update(next) }
    } else if (allShipped && next.status !== 'CONSEGNATO') {
      const ok = await askConfirm({
        title: 'Ordine completo?',
        body: ['Con questa spedizione tutti gli articoli risultano spediti.', 'Segnare l\'ordine come CONSEGNATO?'],
        confirmLabel: 'Segna consegnato', cancelLabel: 'Non ancora', tone: 'green',
      })
      const status = ok ? 'CONSEGNATO' : BEFORE_SHIPPING.includes(next.status) ? 'CONSEGNA PARZIALE' : null
      if (status && await quickUpdateStatus(next.id, status)) { next = { ...next, status }; update(next) }
    }
    setBusy(false)
    onClose()
  }

  const redownload = (d) => {
    const ids = d.articles || []
    const arts = allArticles.filter(a => ids.includes(a.id))
    if (!arts.length) { showAlert({ title: 'Articoli non più presenti', body: ['Gli articoli di questa spedizione sono stati tolti dall\'ordine.'] }); return }
    buildDeliveryPdf(order, arts, d.date, d).then(b => shareOrDownload(b, deliveryPdfName(order))).catch(pdfError)
  }

  const cancel = async (d) => {
    const n = (d.articles || []).length
    const ok = await askConfirm({
      title: `Annullare la spedizione del ${d.date}?`,
      body: [`${n} articol${n === 1 ? 'o torna' : 'i tornano'} da spedire. Usalo solo per una spedizione registrata per errore.`],
      confirmLabel: 'Annulla spedizione', cancelLabel: 'Indietro', tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    const list = await removeDelivery(order.id, d.id)
    setBusy(false)
    if (!list) { showAlert({ title: 'Non annullata', body: ['Riprova tra poco.'] }); return }
    const still = new Set(list.flatMap(x => x.articles || []))
    const freed = (d.articles || []).filter(id => !still.has(id))
    update({ ...withDelivered(order, freed, false), deliveries: list })
    // Gli articoli tornati da spedire rientrano nella selezione
    setSelected(prev => new Set([...prev, ...allArticles.map((a, i) => freed.includes(a.id) ? i : null).filter(i => i !== null)]))
  }

  const piecesOf = (d) => allArticles.filter(a => (d.articles || []).includes(a.id)).reduce((s, a) => s + artPieceCount(a), 0)
  const sortedDeliveries = [...deliveries].sort((a, b) => toISO(b.date).localeCompare(toISO(a.date)))

  const row = (art, i) => {
    const pz = artPieceCount(art)
    const done = art.delivered
    return (
      <label key={art.id || i} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 4px', cursor:'pointer', borderRadius:4, background: selected.has(i) ? SURFACE_2 : 'transparent', opacity: done && !selected.has(i) ? 0.6 : 1 }}>
        <input type="checkbox" checked={selected.has(i)} onChange={() => toggle(i)} style={{ accentColor:GOLD, width:15, height:15, flexShrink:0 }} />
        <div style={{ flex:1 }}>
          <div style={{ fontSize:13, color:CREAM }}>{art.description || '—'}</div>
          <div style={{ fontSize:11, color:MUTED }}>{[art.category, art.line].filter(Boolean).join(' · ')}</div>
          {done && <div style={{ fontSize:11, color:GREEN_TEXT, marginTop:2 }}>✓ {shippedOn[art.id] ? `Spedito il ${short(shippedOn[art.id])}` : 'Già segnato spedito'}</div>}
        </div>
        <div style={{ textAlign:'right', flexShrink:0 }}>
          <div style={{ fontSize:11, color:CLAY_TEXT, fontWeight:600 }}>{art.color}</div>
          <div style={{ fontSize:12, color:MUTED }}>{pz} pz</div>
        </div>
      </label>
    )
  }
  const label = { fontSize:11, letterSpacing:2, color:MUTED }

  return (
    <div style={{ position:'fixed', inset:0, background:OVERLAY, zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center' }}>
      <div style={{ background:RAISED, border:`1px solid ${BORDER}`, borderRadius:12, padding:28, width:520, maxWidth:'92vw', maxHeight:'88vh', overflowY:'auto', display:'flex', flexDirection:'column', gap:16 }}>

        <div>
          <div style={{ fontSize:11, letterSpacing:3, color:MUTED, marginBottom:4 }}>REGISTRA SPEDIZIONE</div>
          <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 15, color:CREAM }}>{order.client}{savedOrder && <span style={{ color:MUTED, fontWeight:400 }}> · {order.id}</span>}</div>
          <div style={{ fontSize:12, color:MUTED, marginTop:4 }}>
            {toShipIdx.length
              ? `Da spedire: ${toShipIdx.length} articol${toShipIdx.length === 1 ? 'o' : 'i'} · ${pieces(toShipIdx)} pz${shippedIdx.length ? ` — già spediti ${pieces(shippedIdx)} pz` : ''}`
              : 'Tutti gli articoli risultano già spediti.'}
          </div>
        </div>

        <div style={{ display:'flex', gap:16, alignItems:'flex-end', flexWrap:'wrap' }}>
          <div style={{ width:200 }}><DatePicker label="Data spedizione" value={shipISO} onChange={v => setShipISO(v || todayISO())} /></div>
          <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:12, color:MUTED, cursor:'pointer', paddingBottom:8 }}>
            <input type="checkbox" checked={withPdf} onChange={e => setWithPdf(e.target.checked)} style={{ accentColor:GOLD, width:14, height:14 }} />
            Scarica anche la bolla
          </label>
        </div>

        <DeliveryFields value={info} onChange={setInfo} />
        <div style={{ fontSize:11, color:MUTED, marginTop:-8 }}>Facoltativi: se non li hai ancora, li aggiungi dopo dalla spedizione registrata.</div>

        <div style={{ borderTop:`1px solid ${BORDER}`, borderBottom:`1px solid ${BORDER}`, paddingTop:8, paddingBottom:8 }}>
          <div style={{ ...label, marginBottom:4 }}>COSA PARTE CON QUESTA SPEDIZIONE</div>
          {toShipIdx.length > 0 && (
            <label style={{ display:'flex', alignItems:'center', gap:10, padding:'6px 4px', cursor:'pointer', borderBottom:`1px solid ${LINE}`, marginBottom:4 }}>
              <input type="checkbox" checked={allToShipSelected} onChange={toggleAll} style={{ accentColor:GOLD, width:15, height:15 }} />
              <span style={{ fontSize:12, color:MUTED }}>Tutti i rimanenti</span>
            </label>
          )}
          {toShipIdx.map(i => row(allArticles[i], i))}

          {shippedIdx.length > 0 && (
            <div style={{ marginTop:6 }}>
              <button onClick={() => setShowShipped(v => !v)} style={{ padding:'6px 4px', background:'none', border:0, color:MUTED, fontSize:12, fontFamily:SANS, cursor:'pointer' }}>
                {showShipped ? '▾' : '▸'} Già spediti ({shippedIdx.length}) — da rimandare?
              </button>
              {showShipped && shippedIdx.map(i => row(allArticles[i], i))}
            </div>
          )}
        </div>

        {selected.size > 0 && !canRecord && (
          <div style={{ fontSize:11, color:CLAY_TEXT }}>
            Salva l'ordine per registrare la spedizione: ora viene creato solo il PDF.
          </div>
        )}

        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap' }}>
          <div style={{ fontSize:12, color: selected.size ? CREAM : MUTED }}>
            {selected.size > 0
              ? `${selected.size} articol${selected.size === 1 ? 'o' : 'i'} · ${picked.reduce((s,a)=>s+artPieceCount(a),0)} pz`
              : 'Nessun articolo selezionato'}
          </div>
          <div style={{ display:'flex', gap:10 }}>
            <button onClick={onClose} style={{ padding:'8px 18px', fontSize:11, letterSpacing:1, background:'transparent', border:`1px solid ${BORDER}`, color:MUTED, borderRadius:4, cursor:'pointer' }}>
              Chiudi
            </button>
            <button onClick={generate} disabled={selected.size === 0 || busy} style={{ padding:'8px 18px', fontSize:11, letterSpacing:1, fontWeight:600, background: selected.size > 0 ? GOLD : SURFACE_2, border:`1px solid ${selected.size > 0 ? GOLD : BORDER}`, color: selected.size > 0 ? INK : MUTED, borderRadius:4, cursor: selected.size > 0 && !busy ? 'pointer' : 'default' }}>
              {busy ? 'Registrazione…' : canRecord ? 'Registra spedizione' : '↓ Genera bolla'}
            </button>
          </div>
        </div>

        {sortedDeliveries.length > 0 && (
          <div>
            <div style={{ ...label, marginBottom:6 }}>SPEDIZIONI GIÀ REGISTRATE</div>
            {sortedDeliveries.map(d => (
              <div key={d.id} style={{ display:'flex', alignItems:'flex-start', gap:10, padding:'8px 0', borderBottom:`1px solid ${LINE}` }}>
                <div style={{ flex:1, fontSize:12, color:CREAM }}>
                  {d.date} <span style={{ color:MUTED }}>· {(d.articles || []).length} articol{(d.articles || []).length === 1 ? 'o' : 'i'} · {piecesOf(d)} pz</span>
                  <div style={{ fontSize:11, color: d.arrived ? GREEN : MUTED, marginTop:2 }}>{d.arrived ? `✓ Arrivata il ${short(d.arrived)}` : 'In viaggio'}</div>
                  <div style={{ marginTop:4 }}><DeliveryInfo orderId={order.id} delivery={d} disabled={busy} onSaved={list => update({ ...order, deliveries: list })} /></div>
                </div>
                <button onClick={() => redownload(d)} disabled={busy} style={{ padding:'4px 10px', fontSize:11, background:'transparent', border:`1px solid ${LINE_STRONG}`, color:MUTED, borderRadius:4, cursor:'pointer' }}>↓ Bolla</button>
                <button onClick={() => cancel(d)} disabled={busy} title="Annulla spedizione" style={{ padding:'4px 8px', fontSize:11, background:'transparent', border:`1px solid ${BORDER}`, color:MUTED, borderRadius:4, cursor:'pointer' }}>✕</button>
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  )
}

// gg/mm/aaaa → aaaa-mm-gg, per ordinare le spedizioni dalla più recente
function toISO(it) {
  const [d, m, y] = String(it || '').split('/')
  return y ? `${y}-${(m || '').padStart(2, '0')}-${(d || '').padStart(2, '0')}` : ''
}
