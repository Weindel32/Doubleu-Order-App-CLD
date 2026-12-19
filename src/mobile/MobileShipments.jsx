import { useState } from 'react'
import { MUTED, CREAM, FAINT, LINE, LINE_SOFT, SURFACE, ALERT, SUCCESS, BRASS, SANS, SERIF, NUMS, statusLabel, STATUS_COLORS } from '../tokens.js'
import { Segment, SearchField, ListMeta, emptyText, listStyle, nameStyle, metaStyle, labelCaps, Dot, Field, ghostBtn, primaryBtn, neutralChip } from './ui.jsx'
import { TrackingLink } from '../components/DeliveryInfo.jsx'
import { showAlert } from '../components/ConfirmDialog.jsx'
import { fmtDate, recipientLabel, todayISO } from '../utils/samples.js'
import { shipmentRows, courierAverages, isLateInTransit, daysSinceDate, workingDaysBetween, LATE_TRANSIT_DAYS } from '../lib/shipping.js'
import { saveShipmentArrival } from '../lib/dataService.js'
import ShipNotice from '../components/ShipNotice.jsx'
import { orderNotice, sampleNotice } from '../lib/shipNotice.js'

// Spedizioni su iPhone: cosa è in viaggio, da quanti giorni, il tracking a un
// tocco (il numero si copia, per incollarlo dove il corriere non lo riceve
// dal link) e la consegna da segnare sul posto. Stesse regole del desktop.

const gg = (n) => `${n.toLocaleString('it-IT', { maximumFractionDigits: 1 })} gg`

export default function MobileShipments({ orders, samples, clients, prospects, onSelectOrder, onOrderDeliveryUpdate, onSamplesChanged }) {
  const [tab, setTab]       = useState('transit')
  const [search, setSearch] = useState('')
  const [openKey, setOpenKey] = useState(null)
  const [date, setDate]     = useState(todayISO())
  const [busy, setBusy]     = useState(false)

  const rows = shipmentRows(orders, samples, sh => recipientLabel(sh, clients, prospects))
  const inTransit = rows.filter(r => !r.arrived)
  const late = inTransit.filter(r => isLateInTransit(r))
  const history = rows.filter(r => r.arrived)
  const averages = courierAverages(rows)

  const q = search.trim().toLowerCase()
  const list = (tab === 'transit' ? inTransit : history)
    .filter(r => !q || [r.client, r.ref, r.courier, r.tracking].filter(Boolean).join(' ').toLowerCase().includes(q))

  const toggle = (r) => { setOpenKey(k => k === r.key ? null : r.key); setDate(r.arrived || todayISO()) }

  const save = async (r, iso) => {
    if (iso && iso < r.shipped) { showAlert({ title: 'Data non valida', body: [`La spedizione è partita il ${fmtDate(r.shipped)}: non può essere consegnata prima.`] }); return }
    setBusy(true)
    const res = await saveShipmentArrival(r, iso)
    setBusy(false)
    if (!res) { showAlert({ title: 'Data non salvata', body: ['Riprova tra poco.'] }); return }
    if (r.kind === 'ordine') {
      onOrderDeliveryUpdate?.({ id: r.order.id, deliveries: res.deliveries, ...(res.patch || {}) })
      if (res.patch?.status === 'CONSEGNATO') showAlert({ title: 'Ordine consegnato', body: [`${r.order.id} · ${r.client}: tutte le spedizioni sono arrivate.`] })
    } else await onSamplesChanged?.()
    setOpenKey(null)
  }

  return (
    <div style={{ padding: '4px 20px 24px' }}>
      {/* Numeri in alto: in viaggio, da controllare, tempi medi */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
        <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: 14 }}>
          <div style={labelCaps}>In viaggio</div>
          <div style={{ fontFamily: SERIF, fontSize: 32, color: CREAM, fontVariantNumeric: NUMS }}>{inTransit.length}</div>
        </div>
        <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: 14 }}>
          <div style={labelCaps}>Da controllare</div>
          <div style={{ fontFamily: SERIF, fontSize: 32, color: late.length ? ALERT : CREAM, fontVariantNumeric: NUMS }}>{late.length}</div>
          <div style={{ fontSize: 12, color: FAINT }}>oltre {LATE_TRANSIT_DAYS} giorni</div>
        </div>
      </div>
      {averages.length > 0 && (
        <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: 14, marginBottom: 16 }}>
          <div style={labelCaps}>Tempi medi di consegna</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', marginTop: 8 }}>
            {averages.map(a => (
              <div key={a.courier} style={{ fontSize: 15, color: CREAM, fontVariantNumeric: NUMS }}>
                {a.courier} <span style={{ color: BRASS }}>{gg(a.avg)}</span> <span style={{ fontSize: 12, color: FAINT }}>· {a.count}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 12, color: FAINT, marginTop: 6 }}>Giorni lavorativi, dalla partenza alla consegna</div>
        </div>
      )}

      <Segment fill label="Spedizioni" value={tab} onChange={k => { setTab(k); setOpenKey(null) }}
        items={[{ key: 'transit', label: 'In viaggio', count: inTransit.length }, { key: 'history', label: 'Storico', count: history.length }]}/>
      <div style={{ marginTop: 12 }}>
        <SearchField value={search} onChange={setSearch} placeholder="Club, ordine, tracking" label="Cerca spedizioni"/>
      </div>
      <ListMeta>{list.length} spedizion{list.length === 1 ? 'e' : 'i'}</ListMeta>

      {list.length === 0 ? (
        <div style={emptyText}>{tab === 'transit' ? 'Niente in viaggio' : 'Nessuna spedizione consegnata'}</div>
      ) : (
        <div style={listStyle}>
          {list.map(r => {
            const days = daysSinceDate(r.shipped)
            const isLate = isLateInTransit(r)
            const transit = r.arrived ? workingDaysBetween(r.shipped, r.arrived) : null
            const open = openKey === r.key
            return (
              <div key={r.key} style={{ padding: '14px 0', borderBottom: `1px solid ${LINE_SOFT}` }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={nameStyle}>{r.client}</div>
                    <div style={{ ...metaStyle, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {r.kind === 'ordine'
                        ? <><Dot color={(STATUS_COLORS[r.order.status] || STATUS_COLORS.PREVENTIVO).dot} size={6}/>{r.ref} · {statusLabel(r.order.status)}</>
                        : <>Campioni · {r.articles} articol{r.articles === 1 ? 'o' : 'i'}</>}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, fontVariantNumeric: NUMS }}>
                    {r.arrived
                      ? <div style={{ fontSize: 15, color: SUCCESS }}>{transit === null ? '—' : `${transit} gg lav.`}</div>
                      : <div style={{ fontSize: 15, color: isLate ? ALERT : CREAM }}>{days === 0 ? 'Oggi' : `${days} gg`}</div>}
                    <div style={{ fontSize: 12, color: FAINT }}>{r.arrived ? `arrivata ${fmtDate(r.arrived)}` : `partita ${fmtDate(r.shipped)}`}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 14 }}>
                  <span style={{ ...neutralChip }}>{r.courier || 'Corriere ?'}</span>
                  {r.tracking
                    ? <TrackingLink courier={r.courier} tracking={r.tracking} style={{ fontSize: 14, fontVariantNumeric: NUMS }}/>
                    : r.courier !== 'A mano' && <span style={{ color: FAINT, fontSize: 13 }}>tracking da inserire</span>}
                </div>

                {!r.arrived && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
                    <span style={{ fontSize: 13, color: FAINT }}>Avvisa il cliente</span>
                    <ShipNotice size="lg" notice={r.kind === 'ordine' ? orderNotice(r.order, r.delivery) : sampleNotice(r.sample, clients, prospects)}/>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  {!r.arrived && <button disabled={busy} onClick={() => save(r, todayISO())} style={{ ...primaryBtn(busy), flex: 1, minHeight: 44, fontSize: 14 }}>Consegnata oggi</button>}
                  <button onClick={() => toggle(r)} style={{ ...ghostBtn, flex: r.arrived ? 1 : '0 0 auto', minHeight: 44, fontSize: 14 }}>{r.arrived ? 'Cambia data' : 'Altra data'}</button>
                  {r.kind === 'ordine' && <button onClick={() => onSelectOrder?.(r.order)} style={{ ...ghostBtn, minHeight: 44, fontSize: 14 }}>Ordine</button>}
                </div>

                {open && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
                    <Field type="date" value={date} min={r.shipped} max={todayISO()} onChange={e => setDate(e.target.value)} style={{ flex: 1 }} aria-label="Data di consegna"/>
                    <button disabled={busy || !date} onClick={() => save(r, date)} style={{ ...primaryBtn(busy || !date), minHeight: 48, fontSize: 14 }}>Salva</button>
                  </div>
                )}
                {open && r.arrived && (
                  <button disabled={busy} onClick={() => save(r, '')} style={{ marginTop: 8, padding: 0, background: 'none', border: 0, color: MUTED, fontFamily: SANS, fontSize: 13 }}>Togli la consegna (di nuovo in viaggio)</button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
