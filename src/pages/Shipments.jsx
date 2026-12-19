import { useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import DatePicker from '../components/DatePicker.jsx'
import { TrackingLink } from '../components/DeliveryInfo.jsx'
import { showAlert } from '../components/ConfirmDialog.jsx'
import { MUTED, CREAM, FAINT, LINE, LINE_SOFT, CHIP_BORDER, RAISED, SURFACE, ROW_HOVER, ALERT, SUCCESS, BRASS, SANS, SERIF, NUMS, s, badgeStyle, statusLabel } from '../tokens.js'
import { fmtDate, recipientLabel } from '../utils/samples.js'
import { shipmentRows, courierAverages, isLateInTransit, daysSinceDate, workingDaysBetween, LATE_TRANSIT_DAYS } from '../lib/shipping.js'
import { saveShipmentArrival } from '../lib/dataService.js'
import ShipNotice from '../components/ShipNotice.jsx'
import { orderNotice, sampleNotice } from '../lib/shipNotice.js'
import { useShipNotices, lastNotice } from '../lib/shipNotices.js'

// Spedizioni: tutto ciò che è partito, ordini e campioni, in un posto solo.
// «In viaggio» sono le spedizioni senza data di consegna; segnandola la
// spedizione passa allo storico e, se era l'ultima, l'ordine diventa
// Consegnato. Dalle due date escono i tempi medi di consegna per corriere.

const th = { ...s.th, padding: '16px 12px' }
const td = { padding: '14px 12px', borderBottom: `1px solid ${LINE_SOFT}`, verticalAlign: 'middle' }
const segStyle = (active) => ({ height: 32, padding: '0 14px', borderRadius: 7, border: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 13, fontWeight: 500, background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED, whiteSpace: 'nowrap' })
const kindChip = { display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px', borderRadius: 10, fontSize: 11.5, color: MUTED, border: `1px solid ${CHIP_BORDER}` }
const rowHover = {
  onMouseEnter: e => { e.currentTarget.style.background = ROW_HOVER },
  onMouseLeave: e => { e.currentTarget.style.background = 'transparent' },
}
const gg = (n) => `${n.toLocaleString('it-IT', { maximumFractionDigits: 1 })} gg`

export default function Shipments({ orders, samples, clients, prospects, onOpenOrder, onOrderDeliveryUpdate, onSamplesChanged, onOpenSamples }) {
  const [tab, setTab]       = useState('transit')
  const [kind, setKind]     = useState('all')
  const [search, setSearch] = useState('')
  const [busy, setBusy]     = useState(null)
  const [notifyOnly, setNotifyOnly] = useState(false)

  const rows = shipmentRows(orders, samples, sh => recipientLabel(sh, clients, prospects))
  const inTransit = rows.filter(r => !r.arrived)
  const late = inTransit.filter(r => isLateInTransit(r))
  const averages = courierAverages(rows)
  const shipNotices = useShipNotices()
  const sendOf = (r) => r.kind === 'ordine' ? { kind: 'ordine', orderId: r.order.id, deliveryId: r.delivery.id } : { kind: 'campioni', sampleId: r.sample.id }
  const toNotify = inTransit.filter(r => !lastNotice(shipNotices, sendOf(r)))

  const q = search.trim().toLowerCase()
  const list = (tab === 'transit' ? (notifyOnly ? toNotify : inTransit) : rows.filter(r => r.arrived))
    .filter(r => kind === 'all' || r.kind === kind)
    .filter(r => !q || [r.client, r.ref, r.courier, r.tracking].filter(Boolean).join(' ').toLowerCase().includes(q))

  // Data di consegna (ISO dal calendario; '' = di nuovo in viaggio)
  const setArrival = async (r, iso) => {
    if (iso && iso < r.shipped) { showAlert({ title: 'Data non valida', body: [`La spedizione è partita il ${fmtDate(r.shipped)}: non può essere consegnata prima.`] }); return }
    setBusy(r.key)
    const res = await saveShipmentArrival(r, iso)
    if (!res) { setBusy(null); showAlert({ title: 'Data non salvata', body: ['Riprova tra poco.'] }); return }
    if (r.kind === 'ordine') {
      onOrderDeliveryUpdate?.({ id: r.order.id, deliveries: res.deliveries, ...(res.patch || {}) })
      if (res.patch?.status === 'CONSEGNATO') showAlert({ title: 'Ordine consegnato', body: [`${r.order.id} · ${r.client}: tutte le spedizioni sono arrivate.`] })
    } else await onSamplesChanged?.()
    setBusy(null)
  }

  const avgSub = averages.length
    ? averages.map(a => `${a.courier} ${gg(a.avg)}`).join(' · ')
    : 'Servono spedizioni con data di consegna'

  return (
    <div>
      <PageHeader label="Ordini e campioni · partenza e consegna" title="Spedizioni"/>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE, overflow: 'hidden', marginBottom: 28 }}>
        <StatCard bare divider label="In viaggio" value={inTransit.length}
          sub={`${inTransit.filter(r => r.kind === 'ordine').length} ordini · ${inTransit.filter(r => r.kind === 'campioni').length} campioni`}/>
        <StatCard bare divider label="Da controllare" value={late.length}
          sub={`In viaggio da più di ${LATE_TRANSIT_DAYS} giorni`}/>
        <StatCard bare divider label="Da avvisare" value={toNotify.length}
          sub={notifyOnly ? 'Filtro attivo · tocca per vederle tutte' : 'In viaggio, email al cliente non ancora inviata'}
          title="Mostra solo le spedizioni da avvisare" onClick={() => { setTab('transit'); setNotifyOnly(v => !v) }}/>
        <StatCard bare label="Tempi medi di consegna" value={averages[0] ? gg(averages[0].avg) : '—'}
          sub={averages[0] ? `${avgSub} · giorni lavorativi` : avgSub}/>
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <div role="tablist" aria-label="Spedizioni" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 10, background: SURFACE, border: `1px solid ${LINE}` }}>
            <button role="tab" aria-selected={tab === 'transit'} onClick={() => setTab('transit')} style={segStyle(tab === 'transit')}>In viaggio</button>
            <button role="tab" aria-selected={tab === 'history'} onClick={() => { setTab('history'); setNotifyOnly(false) }} style={segStyle(tab === 'history')}>Storico</button>
          </div>
          <div role="tablist" aria-label="Tipo" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 10, background: SURFACE, border: `1px solid ${LINE}` }}>
            {[['all', 'Tutte'], ['ordine', 'Ordini'], ['campioni', 'Campioni']].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)} style={segStyle(kind === k)}>{l}</button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 240px', minWidth: 0, justifyContent: 'flex-end' }}>
          <span style={{ fontSize: 12.5, color: FAINT, whiteSpace: 'nowrap', fontVariantNumeric: NUMS }}>{list.length} spedizioni</span>
          <label className="du-field" style={{ flex: '0 1 300px', minWidth: 160, display: 'flex', alignItems: 'center', gap: 10, height: 40, padding: '0 14px', boxSizing: 'border-box', borderRadius: 10, background: s.input.background, border: `1px solid ${LINE}`, color: FAINT }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" style={{ flexShrink: 0 }}><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
            <input className="du-bare" aria-label="Cerca spedizioni" placeholder="Cerca per club, ordine, tracking…"
              value={search} onChange={e => setSearch(e.target.value)}
              style={{ flex: 1, minWidth: 0, background: 'none', border: 0, outline: 0, color: CREAM, font: 'inherit', fontSize: 13, padding: 0 }}/>
          </label>
        </div>
      </div>

      {list.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: MUTED }}>
          <div style={{ fontFamily: SERIF, fontSize: 24, color: CREAM }}>
            {tab === 'transit' ? 'Niente in viaggio' : 'Nessuna spedizione consegnata'}
          </div>
          <div style={{ fontSize: 13, marginTop: 10 }}>
            {tab === 'transit'
              ? 'Le spedizioni registrate da un ordine («Registra spedizione») o dalle Campionature compaiono qui finché non segni la consegna.'
              : 'Qui restano le spedizioni con la data di consegna, con i giorni di viaggio.'}
          </div>
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE }}>
          <table style={{ ...s.table, tableLayout: 'fixed', minWidth: 900 }}>
            <colgroup>
              <col style={{ width: '30%' }}/>
              <col style={{ width: 110 }}/>
              <col/>
              <col style={{ width: 130 }}/>
              <col style={{ width: 190 }}/>
            </colgroup>
            <thead>
              <tr>
                <th style={{ ...th, paddingLeft: 20 }}>Spedizione</th>
                <th style={th}>Partita</th>
                <th style={th}>Corriere · tracking</th>
                <th style={th}>{tab === 'transit' ? 'In viaggio' : 'Viaggio'}</th>
                <th style={th}>Consegna</th>
              </tr>
            </thead>
            <tbody>
              {list.map(r => {
                const days = daysSinceDate(r.shipped)
                const isLate = isLateInTransit(r)
                const transit = r.arrived ? workingDaysBetween(r.shipped, r.arrived) : null
                const open = () => r.kind === 'ordine' ? onOpenOrder?.(r.order) : onOpenSamples?.()
                return (
                  <tr key={r.key} {...rowHover}>
                    <td style={{ ...td, paddingLeft: 20 }}>
                      <button onClick={open} style={{ padding: 0, background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', fontFamily: SANS, color: CREAM, fontSize: 14, fontWeight: 500 }}>{r.client}</button>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, fontSize: 12.5, color: FAINT, flexWrap: 'wrap' }}>
                        {r.kind === 'ordine'
                          ? <><span style={{ fontVariantNumeric: NUMS }}>{r.ref}</span><span style={{ ...badgeStyle(r.order.status), height: 20, fontSize: 11.5 }}>{statusLabel(r.order.status)}</span></>
                          : <span style={kindChip}>Campioni</span>}
                        <span>{r.articles} articol{r.articles === 1 ? 'o' : 'i'}{r.packages ? ` · ${r.packages} coll${r.packages === 1 ? 'o' : 'i'}` : ''}</span>
                      </div>
                    </td>
                    <td style={{ ...td, fontVariantNumeric: NUMS, color: CREAM, fontSize: 13.5 }}>{fmtDate(r.shipped)}</td>
                    <td style={{ ...td, fontSize: 13 }}>
                      <div style={{ color: r.courier ? CREAM : FAINT }}>{r.courier || 'Corriere da inserire'}</div>
                      {r.tracking
                        ? <div style={{ marginTop: 3, fontVariantNumeric: NUMS, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><TrackingLink courier={r.courier} tracking={r.tracking}/></div>
                        : r.courier !== 'A mano' && <div style={{ marginTop: 3, fontSize: 12, color: FAINT }}>Tracking da inserire</div>}
                      {!r.arrived && <ShipNotice style={{ marginTop: 8 }} notice={r.kind === 'ordine' ? orderNotice(r.order, r.delivery) : sampleNotice(r.sample, clients, prospects)}/>}
                    </td>
                    <td style={{ ...td, fontVariantNumeric: NUMS, fontSize: 13.5 }}>
                      {r.arrived
                        ? <span style={{ color: SUCCESS }}>{transit === null ? '—' : `${transit} gg lav.`}</span>
                        : <span style={{ color: isLate ? ALERT : CREAM }}>{days === null ? '—' : days === 0 ? 'Partita oggi' : `${days} gg`}{isLate ? ' · controlla' : ''}</span>}
                    </td>
                    <td style={td}>
                      <div style={{ opacity: busy === r.key ? 0.5 : 1, pointerEvents: busy === r.key ? 'none' : 'auto' }}>
                        <DatePicker float="right" value={r.arrived} placeholder="Segna consegna" onChange={v => setArrival(r, v || '')}
                          triggerStyle={{ padding: '5px 10px', fontSize: 12.5, boxSizing: 'border-box', ...(r.arrived ? { borderColor: SUCCESS, color: SUCCESS } : { borderColor: BRASS, color: BRASS }) }}/>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {averages.length > 0 && (
        <div style={{ marginTop: 28, border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE, padding: '20px 24px' }}>
          <div style={{ ...s.statLabel, letterSpacing: '0.1em', marginBottom: 12 }}>Tempi medi di consegna per corriere</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32 }}>
            {averages.map(a => (
              <div key={a.courier}>
                <div style={{ fontSize: 13, color: MUTED }}>{a.courier}</div>
                <div style={{ fontFamily: SERIF, fontSize: 30, color: CREAM, fontVariantNumeric: NUMS }}>{gg(a.avg)}</div>
                <div style={{ fontSize: 12, color: FAINT }}>su {a.count} spedizion{a.count === 1 ? 'e' : 'i'} · giorni lavorativi</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
