import { useState, useRef, useEffect } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import { MUTED, CREAM, FAINT, STEEL, BRASS, SUCCESS, ALERT, INK, SURFACE, RAISED, LINE, LINE_SOFT, LINE_STRONG, CHIP_BORDER, SANS, SERIF, NUMS, statusLabel } from '../tokens.js'
import { s, btnStyle } from '../tokens.js'
import { showAlert } from '../components/ConfirmDialog.jsx'
import { annualReport, reportOrders, reportYears } from '../lib/annualReport.js'
import { fetchOrderMargins } from '../lib/orderMarginsApi.js'
import { buildAnnualPdf, annualPdfName } from '../utils/pdfAnnual.js'
import { shareOrDownload } from '../lib/sizesPdf.js'
import { getAllArticles, artPieceCount, orderTotal, isConfirmed, isCancelled } from '../utils/helpers.js'
import { clientPaymentDelays, MIN_INCASSI_PER_GIUDIZIO } from '../utils/payments.js'
import { deliveryPerformance } from '../lib/delay.js'
import { sampleStats, euro, itemOutcome } from '../utils/samples.js'
import { YearlyRevenueCard, TopClubsCard } from '../components/RevenueCards.jsx'
import { CHANNELS, channelLabel, isAiChannel, aiOption } from '../utils/channels.jsx'

// ─── Stile grafici (DESIGN §2, fase 3e) ──────────────────────────
// BRASS serie principale, STEEL secondaria; le serie in più sono le
// stesse due attenuate. Assi e griglie in LINE, cifre tabulari.
const SERIES = [
  { c: BRASS, o: 1 }, { c: STEEL, o: 1 }, { c: BRASS, o: 0.55 }, { c: STEEL, o: 0.55 },
  { c: MUTED, o: 0.6 }, { c: FAINT, o: 0.45 }, { c: MUTED, o: 0.3 },
]
const box      = { background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: '22px 26px', minWidth: 0 }
const band     = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE, overflow: 'hidden' }
const tableBox = { overflowX: 'auto', border: `1px solid ${LINE}`, borderRadius: 14, background: SURFACE }
const grid2    = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 20 }
const th       = { ...s.th, padding: '14px 16px' }
const thR      = { ...th, textAlign: 'right' }
const td       = { padding: '14px 16px', borderBottom: `1px solid ${LINE_SOFT}`, fontSize: 14, color: CREAM, fontVariantNumeric: NUMS, verticalAlign: 'middle' }
const tdR      = { ...td, textAlign: 'right', whiteSpace: 'nowrap' }
const tdName   = { ...td, fontSize: 15, fontWeight: 500 }
const tdMuted  = { ...td, color: MUTED }
const tdMutedR = { ...tdR, color: MUTED }
const legendDot = (c, o = 1) => ({ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: c, opacity: o, flexShrink: 0 })
const track    = (h = 6) => ({ height: h, background: RAISED, borderRadius: h / 2, overflow: 'hidden' })
const neutralChip = { display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 9px', borderRadius: 11, fontSize: 12, fontWeight: 500, color: CREAM, border: `1px solid ${CHIP_BORDER}`, whiteSpace: 'nowrap' }

// Titolo di sezione della pagina: serif 26, filo sopra (DESIGN §3).
function SectionTitle({ title, sub }) {
  return (
    <div style={{ marginTop: 44, paddingTop: 28, borderTop: `1px solid ${LINE}`, marginBottom: 20 }}>
      <h2 style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 500, color: CREAM, margin: 0, lineHeight: 1.15 }}>{title}</h2>
      {sub && <div style={{ fontSize: 12.5, color: FAINT, marginTop: 6, lineHeight: 1.6 }}>{sub}</div>}
    </div>
  )
}

// Barre orizzontali a serie unica: riempimento BRASS su traccia RAISED.
function BarChart({ data, title, labelFn, color = BRASS }) {
  const entries = Object.entries(data).sort((a,b)=>b[1]-a[1])
  const maxVal  = Math.max(...entries.map(e=>e[1]),1)
  return (
    <div style={box}>
      <div style={s.cardTitle}>{title}</div>
      <div style={{display:'flex',flexDirection:'column',gap:14}}>
        {entries.map(([label,val])=>(
          <div key={label}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,marginBottom:6}}>
              <span style={{fontSize:13,color:CREAM}}>{labelFn ? labelFn(label) : label}</span>
              <span style={{fontSize:14,fontWeight:500,color:CREAM,fontVariantNumeric:NUMS,whiteSpace:'nowrap'}}>{val} <span style={{fontSize:12,fontWeight:400,color:FAINT}}>pz</span></span>
            </div>
            <div style={track(6)}>
              <div style={{height:'100%',width:`${Math.round((val/maxVal)*100)}%`,background:color,borderRadius:3,transition:'width 0.6s'}}/>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function MonthlyRevenueChart({ monthlyByYear }) {
  const MONTHS = ['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic']
  const [tooltip, setTooltip] = useState(null)
  const containerRef = useRef(null)
  const hideTimer = useRef(null)

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current) }, [])

  const years = Object.keys(monthlyByYear).map(Number).sort()
  if (years.length === 0) return null

  const maxVal = Math.max(...years.flatMap(y => monthlyByYear[y]), 1)
  const BAR_H = 160

  // Anno più recente = serie principale (BRASS), quelli prima STEEL,
  // il più vecchio attenuato.
  const PALETTE = [
    { bar: STEEL, dot: STEEL, opacity: 0.45 },
    { bar: STEEL, dot: STEEL, opacity: 1 },
    { bar: BRASS, dot: BRASS, opacity: 1 },
  ]
  const getStyle = (year) => PALETTE[Math.max(0, PALETTE.length - years.length + years.indexOf(year))]

  const barW = years.length === 1 ? 22 : years.length === 2 ? 14 : 10

  const showTip = (e, text) => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    if (!containerRef.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const cRect = containerRef.current.getBoundingClientRect()
    setTooltip({ x: rect.left - cRect.left + rect.width / 2, y: rect.top - cRect.top, text })
  }
  const hideTip = () => setTooltip(null)
  const handleTap = (e, text) => {
    if (tooltip?.text === text) { hideTip(); return }
    showTip(e, text)
    hideTimer.current = setTimeout(() => setTooltip(null), 2500)
  }

  // Griglia: tre linee orizzontali (0, metà, massimo) con il valore a sinistra.
  const ticks = [1, 0.5, 0]
  const tickLabel = (t) => `€ ${Math.round(maxVal * t).toLocaleString('it-IT', { maximumFractionDigits: 0 })}`

  return (
    <div style={{...box, position: 'relative'}} ref={containerRef}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:16, marginBottom: 22, flexWrap:'wrap'}}>
        <div style={{...s.cardTitle, marginBottom:0}}>Fatturato mensile</div>
        <div style={{display:'flex', gap: 16, alignItems:'center'}}>
          {years.map(year => {
            const st = getStyle(year)
            return (
              <span key={year} style={{display:'flex', alignItems:'center', gap:7, fontSize:12.5, color:MUTED, fontVariantNumeric:NUMS}}>
                <span style={legendDot(st.dot, st.opacity)}/>
                {year}
              </span>
            )
          })}
        </div>
      </div>
      <div style={{display:'flex', gap:12}}>
        {/* Asse Y */}
        <div style={{position:'relative', width:64, height:BAR_H, flexShrink:0}}>
          {ticks.map(t => (
            <span key={t} style={{position:'absolute', right:0, bottom: t*BAR_H, transform:'translateY(50%)', fontSize:11.5, color:FAINT, fontVariantNumeric:NUMS, whiteSpace:'nowrap'}}>{tickLabel(t)}</span>
          ))}
        </div>
        <div style={{flex:1, minWidth:0}}>
          <div style={{position:'relative'}}>
            {ticks.map(t => (
              <div key={t} style={{position:'absolute', left:0, right:0, bottom: t*BAR_H, borderTop:`1px solid ${LINE}`, pointerEvents:'none'}}/>
            ))}
            <div style={{display:'grid', gridTemplateColumns:'repeat(12,1fr)', gap:6, position:'relative'}}>
              {MONTHS.map((m, i) => {
                const hasData = years.some(y => monthlyByYear[y][i] > 0)
                const tipLines = [m]
                years.forEach(y => { const v = monthlyByYear[y][i]; if (v > 0) tipLines.push(`${y}: € ${v.toLocaleString('it-IT',{maximumFractionDigits:0})}`) })
                return (
                  <div
                    key={m}
                    data-month={m}
                    role="button"
                    aria-label={tipLines.join(', ')}
                    style={{display:'flex', justifyContent:'center', alignItems:'flex-end', gap: years.length > 1 ? 2 : 0, height: BAR_H, cursor: hasData ? 'pointer' : 'default'}}
                    onClick={e => { if (hasData) handleTap(e, tipLines.join('\n')) }}
                  >
                    {years.map(year => {
                      const val = monthlyByYear[year][i]
                      const h = val > 0 ? Math.max(Math.round((val/maxVal)*BAR_H), 3) : 0
                      const st = getStyle(year)
                      return (
                        <div
                          key={year}
                          onMouseEnter={e => { if (val > 0) showTip(e, `${year}: € ${val.toLocaleString('it-IT',{maximumFractionDigits:0})}`) }}
                          onMouseLeave={hideTip}
                          style={{
                            width: barW, height: h,
                            background: st.bar,
                            opacity: st.opacity,
                            borderRadius:'2px 2px 0 0', transition:'height 0.5s',
                          }}
                        />
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
          <div style={{display:'grid', gridTemplateColumns:'repeat(12,1fr)', gap:6, marginTop:8}}>
            {MONTHS.map(m => <span key={m} style={{fontSize:12, color:FAINT, textAlign:'center'}}>{m}</span>)}
          </div>
        </div>
      </div>
      {tooltip && (
        <div style={{
          position: 'absolute', left: tooltip.x, top: Math.max(tooltip.y - 48, 8),
          transform: 'translateX(-50%)', background: INK,
          border: `1px solid ${LINE_STRONG}`, borderRadius: 8, padding: '6px 12px',
          fontSize: 12, color: CREAM, fontVariantNumeric: NUMS, whiteSpace: 'pre',
          lineHeight: 1.7, pointerEvents: 'none', zIndex: 10,
        }}>
          {tooltip.text}
        </div>
      )}
    </div>
  )
}

function DonutChart({ data, title }) {
  const entries = Object.entries(data).sort((a,b)=>b[1]-a[1])
  const total   = entries.reduce((s,[,v])=>s+v,0)
  const r=56,cx=70,cy=70; let cumAngle=-90

  const arcs = entries.map(([label,val],i)=>{
    const pct=val/total, angle=pct*360, start=cumAngle; cumAngle+=angle
    const startRad=(start*Math.PI)/180, endRad=((start+angle)*Math.PI)/180
    const x1=cx+r*Math.cos(startRad),y1=cy+r*Math.sin(startRad)
    const x2=cx+r*Math.cos(endRad),y2=cy+r*Math.sin(endRad)
    return {label,val,pct,color:SERIES[i%SERIES.length],d:`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${angle>180?1:0} 1 ${x2} ${y2} Z`}
  })

  return (
    <div style={box}>
      <div style={s.cardTitle}>{title}</div>
      <div style={{display:'flex',gap:28,alignItems:'center',flexWrap:'wrap'}}>
        <svg width="140" height="140" style={{flexShrink:0}} role="img" aria-label={`${title}: ${total} pezzi`}>
          {arcs.map((arc,i)=><path key={i} d={arc.d} fill={arc.color.c} opacity={arc.color.o} stroke={SURFACE} strokeWidth="1.5"/>)}
          <circle cx={cx} cy={cy} r={r-20} fill={SURFACE}/>
          <text x={cx} y={cy+2} textAnchor="middle" fill={CREAM} fontSize="22" fontFamily={SERIF} fontWeight="500" style={{fontVariantNumeric:NUMS}}>{total}</text>
          <text x={cx} y={cy+18} textAnchor="middle" fill={FAINT} fontSize="11" fontFamily={SANS}>pezzi</text>
        </svg>
        <div style={{flex:1,minWidth:160,display:'flex',flexDirection:'column',gap:10}}>
          {arcs.map((arc,i)=>(
            <div key={i} style={{display:'flex',alignItems:'center',gap:10}}>
              <span style={legendDot(arc.color.c, arc.color.o)}/>
              <span style={{fontSize:13,color:CREAM,flex:1}}>{arc.label}</span>
              <span style={{fontSize:14,fontWeight:500,color:CREAM,fontVariantNumeric:NUMS}}>{arc.val}</span>
              <span style={{fontSize:12.5,color:FAINT,width:40,textAlign:'right',fontVariantNumeric:NUMS}}>{Math.round(arc.pct*100)}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Campionature ────────────────────────────────────────────────
// Quanto pesano i campioni e quanto convertono. L'esito è per riga
// articolo, non per invio: un codice conta come convertito solo se
// quella specifica riga ha portato a un ordine — non basta che
// l'invio contenesse anche altri articoli finiti bene.
function SamplesAnalytics({ shipments }) {
  const stats = sampleStats(shipments)

  // Articolo più campionato e sua resa: quali codici valgono l'invio
  const byArticle = {}
  shipments.forEach(sh => {
    (sh.items || []).forEach(it => {
      const key = it.description || it.sp || '—'
      if (!byArticle[key]) byArticle[key] = { key, sp: it.sp, pieces: 0, sent: 0, won: 0 }
      byArticle[key].pieces += parseInt(it.quantity) || 0
      byArticle[key].sent += 1
      if (itemOutcome(it) === 'ordine') byArticle[key].won += 1
    })
  })
  const articles = Object.values(byArticle).sort((a, b) => b.pieces - a.pieces).slice(0, 8)

  return (
    <>
      <SectionTitle title="Campionature"/>

      <section style={band}>
        <StatCard bare divider label="Invii" value={stats.count} sub={`${stats.pieces} pezzi`}/>
        <StatCard bare divider label="Investito" value={euro(stats.invested)} sub="Merce non rientrata + spedizioni"/>
        <StatCard bare divider label="Conversione" value={stats.conversion === null ? '—' : `${stats.conversion.toFixed(0)}%`} sub={`${stats.converted} diventati ordine`}/>
        <StatCard bare label="Ancora aperti" value={stats.open} sub={`${stats.toFollowUp} da sollecitare`}/>
      </section>

      {articles.length > 0 && (
        <>
          <div style={{...s.cardTitle, marginTop:28}}>Articoli più campionati</div>
          <div style={tableBox}>
            <table style={{...s.table, minWidth:640}}>
              <thead>
                <tr>
                  <th style={{...th, paddingLeft:20}}>Articolo</th><th style={th}>Codice</th>
                  <th style={thR}>Pezzi inviati</th><th style={thR}>Invii</th><th style={{...thR, paddingRight:20}}>Diventati ordine</th>
                </tr>
              </thead>
              <tbody>
                {articles.map(a => (
                  <tr key={a.key}>
                    <td style={{...tdName, paddingLeft:20}}>{a.key}</td>
                    <td style={tdMuted}>{a.sp || '—'}</td>
                    <td style={tdR}>{a.pieces}</td>
                    <td style={tdR}>{a.sent}</td>
                    <td style={{...tdR, paddingRight:20, color: a.won > 0 ? CREAM : FAINT}}>
                      {a.won > 0 ? a.won : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}


// Canali di acquisizione: da dove arrivano i prospect (solo tipo 'cliente')
// e quanto rende ciascun canale in clienti e fatturato confermato.
function ChannelsAnalytics({ prospects, confirmed }) {
  const leads = prospects.filter(p => (p.contact_type || 'cliente') === 'cliente')
  if (!leads.length) return null
  const revenueByClient = {}
  confirmed.forEach(o => { if (o.clientId) revenueByClient[o.clientId] = (revenueByClient[o.clientId] || 0) + orderTotal(o) })
  const rows = {}
  leads.forEach(p => {
    const k = p.channel_origin || ''
    const r = rows[k] || (rows[k] = { channel: k, leads: 0, clients: 0, revenue: 0 })
    r.leads++
    if (p.client_id) { r.clients++; r.revenue += revenueByClient[p.client_id] || 0 }
  })
  const order = (k) => { const i = CHANNELS.indexOf(k); return i < 0 ? 99 : i }
  const byLeads = (a, b) => b.leads - a.leads || order(a.channel) - order(b.channel)
  // Tutte le IA in una riga di totale, con il dettaglio per strumento sotto
  const aiRows = Object.values(rows).filter(r => isAiChannel(r.channel)).sort(byLeads)
  const aiTotal = aiRows.reduce((tot, r) => ({ ...tot, leads: tot.leads + r.leads, clients: tot.clients + r.clients, revenue: tot.revenue + r.revenue }),
    { channel: 'ia-totale', leads: 0, clients: 0, revenue: 0, total: true })
  const main = Object.values(rows).filter(r => !isAiChannel(r.channel))
  if (aiRows.length) main.push(aiTotal)
  const list = []
  main.sort(byLeads).forEach(r => {
    list.push(r)
    if (r.total && (aiRows.length > 1 || aiRows[0].channel !== 'ia')) aiRows.forEach(a => list.push({ ...a, sub: true }))
  })
  const eur = (v) => v > 0 ? `€ ${v.toLocaleString('it-IT', { maximumFractionDigits: 0 })}` : '—'
  return (
    <>
      <div style={{...s.cardTitle, marginTop:28}}>Canali di acquisizione</div>
      <div style={tableBox}>
        <table style={{...s.table, minWidth:760}}>
          <thead>
            <tr>
              <th style={{...th, paddingLeft:20}}>Canale</th><th style={thR}>Prospect</th><th style={thR}>Diventati clienti</th>
              <th style={thR}>Conversione</th><th style={thR}>Fatturato</th><th style={{...thR, paddingRight:20}}>Medio per cliente</th>
            </tr>
          </thead>
          <tbody>
            {list.map(r => (
              <tr key={(r.sub ? 'sub-' : '') + (r.channel || 'none')}>
                <td style={{...td, paddingLeft:r.sub?40:20, fontSize:r.sub?13:14, fontWeight:r.sub?400:500, color:r.total||r.sub||!r.channel?MUTED:CREAM}}>
                  {r.total ? 'IA (totale)' : r.sub ? `↳ ${aiOption(r.channel)}` : r.channel ? channelLabel(r.channel) : 'non indicato'}
                </td>
                <td style={tdR}>{r.leads}</td>
                <td style={tdR}>{r.clients}</td>
                <td style={tdMutedR}>{Math.round(r.clients / r.leads * 100)}%</td>
                <td style={{...tdR, fontWeight:500}}>{eur(r.revenue)}</td>
                <td style={{...tdMutedR, paddingRight:20}}>{r.clients ? eur(r.revenue / r.clients) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

// Report PDF di un anno: due pagine, per la chiusura o per chi non usa l'app.
function AnnualReportButton({ orders }) {
  const years = reportYears(orders)
  const [picked, setPicked] = useState(null)
  const [busy, setBusy] = useState(false)
  if (!years.length) return null
  const year = years.includes(picked) ? picked : years[0]
  const download = async () => {
    setBusy(true)
    try {
      // Il margine arriva dal Production Sheet: se non risponde il report esce lo stesso, senza
      const margins = await fetchOrderMargins(reportOrders(orders, year).map(o => o.id))
        .catch(e => { console.error('Margini:', e); return null })
      const r = annualReport(orders, year, margins)
      await shareOrDownload(await buildAnnualPdf(r), annualPdfName(r))
      if (!margins) showAlert({ title: 'Report senza margine', body: ['Il Production Sheet non ha risposto: il PDF contiene tutto il resto. Riprova tra poco per avere anche il margine.'] })
    } catch (e) {
      console.error('Report annuale:', e)
      showAlert({ title: 'PDF non creato', body: ['Riprova tra poco.'] })
    }
    setBusy(false)
  }
  return (<>
    <select aria-label="Anno del report" value={year} onChange={e => setPicked(+e.target.value)} style={{ ...s.input, width: 'auto' }}>
      {years.map(y => <option key={y} value={y}>{y}</option>)}
    </select>
    <button style={btnStyle(false)} onClick={download} disabled={busy}>{busy ? 'Creo il PDF…' : 'Report PDF'}</button>
  </>)
}

export default function Analytics({ orders, shipments = [], prospects = [] }) {
  const quotes    = orders.filter(o => o.status === 'PREVENTIVO')
  const confirmed = orders.filter(isConfirmed)

  const byCategory={}, byLine={}, byStatus={}, omaggioByCategory={}
  let totalPieces=0, totalOmaggio=0

  confirmed.forEach(order => {
    getAllArticles(order).forEach(art => {
      const pz = artPieceCount(art)
      byCategory[art.category] = (byCategory[art.category]||0)+pz
      byLine[art.line]         = (byLine[art.line]||0)+pz
      totalPieces += pz
      const om = art.omaggio || 0
      if (om > 0) {
        omaggioByCategory[art.category] = (omaggioByCategory[art.category]||0)+om
        totalOmaggio += om
      }
    })
  })

  orders.forEach(o => {
    const pz = o.status === 'CONSEGNA PARZIALE'
      ? getAllArticles(o).filter(a => !a.delivered).reduce((s, a) => s + artPieceCount(a), 0)
      : o.pieces
    byStatus[o.status] = (byStatus[o.status]||0) + pz
  })

  const monthlyByYear = {}
  confirmed.forEach(o => {
    if (!o.date) return
    const parts = o.date.split('/')
    if (parts.length < 3) return
    const month = parseInt(parts[1]) - 1
    const year  = parseInt(parts[2])
    if (month < 0 || month > 11 || isNaN(year) || year < 2000 || year > 2100) return
    if (!monthlyByYear[year]) monthlyByYear[year] = Array(12).fill(0)
    monthlyByYear[year][month] += orderTotal(o)
  })

  // ── Statistiche conversione preventivi (dati reali) ──
  // quotes = tutti i record ancora in stato PREVENTIVO (attivi + persi)
  const activeQuotes       = quotes.filter(o => !o.lost)
  const lostQuotes         = quotes.filter(o => o.lost)
  const convertedQuotesArr = orders.filter(o => o.convertedFromQuote && o.status !== 'PREVENTIVO')

  const openCount      = activeQuotes.length
  const lostCount      = lostQuotes.length
  const convertedCount = convertedQuotesArr.length
  const totalQuotes    = openCount + lostCount + convertedCount
  // Il tasso si calcola solo sui preventivi "decisi" (convertiti o persi), non sugli aperti
  const decidedCount   = convertedCount + lostCount
  const conversionRate = decidedCount > 0 ? Math.round(convertedCount / decidedCount * 100) : 0
  const lostRate       = decidedCount > 0 ? 100 - conversionRate : 0

  const convertedValue = convertedQuotesArr.reduce((s, o) => s + orderTotal(o), 0)
  const lostValue      = lostQuotes.reduce((s, o) => s + orderTotal(o), 0)

  const lossReasons = {}
  lostQuotes.forEach(o => {
    const r = o.lostReason || 'Non specificato'
    lossReasons[r] = (lossReasons[r] || 0) + 1
  })
  const lossReasonRows = Object.entries(lossReasons).sort((a, b) => b[1] - a[1])
  const maxLossReason  = Math.max(...lossReasonRows.map(r => r[1]), 1)

  // ── Ordini annullati (esclusi dai conteggi di produzione/fatturato) ──
  const cancelledOrders = orders.filter(isCancelled)
  const cancelledCount  = cancelledOrders.length
  const cancelledValue  = cancelledOrders.reduce((s, o) => s + orderTotal(o), 0)

  const totalRevenue      = confirmed.reduce((s,o)=>s+orderTotal(o),0)
  const istituzionale     = confirmed.filter(o=>o.orderType!=='soci').reduce((s,o)=>s+orderTotal(o),0)
  const sociShop          = confirmed.filter(o=>o.orderType==='soci').reduce((s,o)=>s+orderTotal(o),0)
  const pctIst            = totalRevenue>0 ? Math.round(istituzionale/totalRevenue*100) : 0
  const pctSoci           = totalRevenue>0 ? Math.round(sociShop/totalRevenue*100) : 0

  const parseItalianDate = str => {
    if (!str) return null
    const [d, m, y] = str.split('/')
    if (!d || !m || !y) return null
    return new Date(parseInt(y), parseInt(m) - 1, parseInt(d))
  }

  const deliveryPerf = deliveryPerformance(orders)

  // Tempo di transito reale: quanto ci mette la merce dalla partenza alla
  // consegna. Separa il ritardo di produzione da quello del corriere.
  const transitPerf = (() => {
    const spediti = orders.filter(o => o.shippedDate && o.actualDeliveryDate)
    const days = spediti.map(o => {
      const sped  = parseItalianDate(o.shippedDate)
      const cons  = parseItalianDate(o.actualDeliveryDate)
      if (!sped || !cons) return null
      const diff = Math.round((cons - sped) / 86400000)
      return diff >= 0 ? diff : null
    }).filter(d => d !== null)
    if (days.length === 0) return null
    return { avg: Math.round(days.reduce((s, d) => s + d, 0) / days.length * 10) / 10, total: days.length }
  })()

  // Puntualita' di pagamento per cliente: media sugli incassi gia' avvenuti,
  // piu' quanto e' ancora aperto e scaduto oggi.
  const paymentBehaviour = clientPaymentDelays(orders).slice(0, 10)

  const byClientSplit = {}
  confirmed.forEach(o => {
    const tot = orderTotal(o)
    if (!byClientSplit[o.client]) byClientSplit[o.client] = { name:o.client, ist:0, soci:0, total:0 }
    byClientSplit[o.client].total += tot
    if (o.orderType==='soci') byClientSplit[o.client].soci += tot
    else byClientSplit[o.client].ist += tot
  })
  const clientSplitRows = Object.values(byClientSplit).filter(c=>c.soci>0||c.ist>0).sort((a,b)=>b.total-a.total)

  if (orders.length === 0) {
    return (
      <div>
        <PageHeader label="Produzione · pezzi e referenze" title="Analytics"/>
        <div style={{textAlign:'center',padding:'80px 0',color:MUTED}}>
          <div style={{fontFamily:SERIF,fontSize:28,color:CREAM,marginBottom:12}}>Nessun dato ancora</div>
          <div style={{fontSize:13}}>I grafici appariranno una volta inseriti gli ordini</div>
        </div>
      </div>
    )
  }

  const topCat = Object.entries(byCategory).sort((a,b)=>b[1]-a[1])[0]
  const eurInt = (v) => `€ ${v.toLocaleString('it-IT',{maximumFractionDigits:0})}`
  const eurDec = (v) => `€ ${v.toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})}`

  return (
    <div>
      <PageHeader label="Produzione · pezzi e referenze" title="Analytics" actions={<AnnualReportButton orders={orders}/>}/>

      {/* ── Fascia KPI ── */}
      <section style={band}>
        <StatCard bare divider label="Pezzi totali prodotti" value={totalPieces} sub="Ordini confermati+"/>
        <StatCard bare divider label="Pezzi in omaggio" value={totalOmaggio} sub={totalPieces>0?`${Math.round(totalOmaggio/totalPieces*100)}% sul totale`:'—'}/>
        <StatCard bare divider label="Categorie attive" value={Object.keys(byCategory).length}/>
        <StatCard bare label="Categoria top" value={topCat?.[0]||'—'} sub={`${topCat?.[1]||0} pz`}/>
      </section>

      {/* ══ Fatturato ══ */}
      <SectionTitle title="Fatturato"/>
      {/* Spostati dalla Dashboard: andamento per anno e migliori club */}
      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap:20, alignItems:'start'}}>
        <YearlyRevenueCard orders={orders}/>
        <TopClubsCard orders={orders}/>
      </div>

      <div style={{marginTop:4}}>
        <MonthlyRevenueChart monthlyByYear={monthlyByYear}/>
      </div>

      <div style={{...s.cardTitle, marginTop:28}}>Per tipo ordine</div>
      <section style={band}>
        <StatCard bare divider label="Fatturato totale" value={eurDec(totalRevenue)}/>
        <StatCard bare divider label="Istituzionale" value={eurDec(istituzionale)} sub={`${pctIst}% sul totale`}/>
        <StatCard bare label="Soci / Shop" value={eurDec(sociShop)} sub={`${pctSoci}% sul totale`}/>
      </section>
      {totalRevenue>0 && (
        <div style={{margin:'18px 0 20px'}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',marginBottom:8,fontSize:12.5,color:MUTED,fontVariantNumeric:NUMS}}>
            <span style={{display:'flex',alignItems:'center',gap:7}}><span style={legendDot(BRASS)}/>{pctIst}% Istituzionale</span>
            <span style={{display:'flex',alignItems:'center',gap:7}}><span style={legendDot(STEEL)}/>{pctSoci}% Soci/Shop</span>
          </div>
          <div style={{...track(6),display:'flex'}}>
            <div style={{width:`${pctIst}%`,background:BRASS,transition:'width 0.4s'}}/>
            <div style={{width:`${pctSoci}%`,background:STEEL,transition:'width 0.4s'}}/>
          </div>
        </div>
      )}
      {clientSplitRows.length>0 && (
        <div style={tableBox}>
          <table style={{...s.table, tableLayout:'fixed', minWidth:760}}>
            <colgroup><col style={{width:'30%'}}/><col/><col/><col/><col style={{width:'24%'}}/></colgroup>
            <thead>
              <tr>
                <th style={{...th, paddingLeft:20}}>Club</th><th style={thR}>Istituzionale</th><th style={thR}>Soci / Shop</th>
                <th style={thR}>Totale</th><th style={{...th, paddingRight:20}}>Mix soci</th>
              </tr>
            </thead>
            <tbody>
              {clientSplitRows.map(c=>(
                <tr key={c.name}>
                  <td style={{...tdName, paddingLeft:20, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{c.name}</td>
                  <td style={tdMutedR}>{c.ist>0?eurInt(c.ist):'—'}</td>
                  <td style={tdMutedR}>{c.soci>0?eurInt(c.soci):'—'}</td>
                  <td style={{...tdR, fontWeight:500}}>{eurInt(c.total)}</td>
                  <td style={{...td, paddingRight:20}}>
                    <div style={{display:'flex',alignItems:'center',gap:10}}>
                      <div style={{...track(4),flex:1,display:'flex'}}>
                        <div style={{width:`${c.total>0?Math.round(c.ist/c.total*100):0}%`,background:BRASS}}/>
                        <div style={{width:`${c.total>0?Math.round(c.soci/c.total*100):0}%`,background:STEEL}}/>
                      </div>
                      <span style={{fontSize:12.5,color:MUTED,whiteSpace:'nowrap'}}>{c.total>0?Math.round(c.soci/c.total*100):0}% Soci</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ══ Consegne e pagamenti ══ */}
      {(deliveryPerf || paymentBehaviour.length > 0) && <SectionTitle title="Consegne e pagamenti"/>}

      {deliveryPerf && (() => {
        // Stessa media di prima: la cifra va nel valore, il verso
        // (anticipo/ritardo) nella riga sotto, così sta su una riga.
        const avgValue = (avg) => avg === null ? '—' : avg < 0 ? `${Math.abs(avg)}gg` : avg === 0 ? 'Puntuale' : `+${avg}gg`
        const avgSub   = (avg) => avg < 0 ? 'anticipo medio' : avg === 0 ? 'in media' : 'ritardo medio'
        const { own } = deliveryPerf
        const ownSub = own.excluded === 0 ? 'nessun ritardo segnato come causa cliente'
          : `${own.avg === null ? '' : `${avgSub(own.avg)} · `}${own.excluded === 1 ? 'escluso 1 ritardo' : `esclusi ${own.excluded} ritardi`} del cliente`
        return (
          <section style={{...band, gridTemplateColumns:'repeat(auto-fit, minmax(160px, 1fr))', marginBottom:20}}>
            <StatCard bare divider label="Performance consegne" value={avgValue(deliveryPerf.avg)} sub={`${avgSub(deliveryPerf.avg)} · su ${deliveryPerf.total} ordini consegnati`}/>
            <StatCard bare divider label="Senza ritardi cliente" value={avgValue(own.avg)} sub={ownSub} title="La nostra puntualità: esclude gli ordini consegnati in ritardo con causa Cliente"/>
            <StatCard bare divider label="Puntuali" value={deliveryPerf.onTime} sub="In data o in anticipo"/>
            <StatCard bare divider label="1–10gg ritardo" value={deliveryPerf.mild}/>
            <StatCard bare divider={!!transitPerf} label="+10gg ritardo" value={deliveryPerf.severe}/>
            {transitPerf && <StatCard bare label="Transito medio" value={`${transitPerf.avg}gg`} sub={`${transitPerf.total} ord.`}/>}
          </section>
        )
      })()}

      {paymentBehaviour.length > 0 && (
        <div style={box}>
          <div style={{...s.cardTitle, marginBottom:6}}>Puntualità di pagamento</div>
          <div style={{ fontSize: 12.5, color: FAINT, marginBottom: 18, lineHeight: 1.6 }}>
            A sinistra come ha pagato in passato, a destra quanto deve adesso. Sono due cose diverse.
            Il ritardo storico e' la mediana: un solo pagamento fuori scala non riscrive il giudizio.
          </div>

          {/* Intestazioni: senza, un ritardo storico e un credito scaduto si
              leggono come se parlassero dello stesso pagamento. */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px 210px', gap: 16, alignItems: 'end', paddingBottom: 10, borderBottom: `1px solid ${LINE}` }}>
            <div/>
            <div style={{ ...s.th, padding: 0, border: 0, textAlign: 'right' }}>Storico incassi</div>
            <div style={{ ...s.th, padding: 0, border: 0, textAlign: 'right' }}>Aperto oggi</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {paymentBehaviour.map((c, idx) => {
              const tone = c.typical === null ? FAINT
                : c.typical <= 0 ? SUCCESS : c.typical <= 10 ? BRASS : ALERT
              // Il numero e' l'informazione, il colore serve solo a scorrere
              // la colonna: +3gg e +40gg non devono diventare lo stesso segno.
              // Un trattino in una colonna "storico incassi" si legge come
              // "non c'e' nulla". Qui invece il dato c'e', ma non e'
              // misurabile: meglio dirlo.
              const label = c.typical === null
                ? (c.unverified > 0 ? 'in attesa' : 'poca storia')
                : c.typical === 0 ? '0 gg'
                : c.typical < 0   ? `${c.typical} gg`
                : `+${c.typical} gg`
              const sotto = c.typical === null
                ? (c.unverified > 0
                    ? `${c.unverified} ${c.unverified === 1 ? 'incasso' : 'incassi'} da verificare`
                    : `${c.count} su ${MIN_INCASSI_PER_GIUDIZIO} per il giudizio`)
                : `${c.count} ${c.count === 1 ? 'incasso' : 'incassi'}${c.worst > 0 ? ` · max +${c.worst}gg` : ''}${c.suspect > 0 ? ` · ${c.suspect} da controllare` : ''}`
              return (
                <div key={c.name} style={{ display: 'grid', gridTemplateColumns: '1fr 150px 210px', gap: 16, alignItems: 'center', padding: '14px 0', borderBottom: idx < paymentBehaviour.length - 1 ? `1px solid ${LINE_SOFT}` : 'none' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 15, color: CREAM, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                    <div style={{ fontSize: 12.5, color: FAINT, marginTop: 3, fontVariantNumeric: NUMS }}>{sotto}</div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                    <span style={{ ...legendDot(tone), width: 7, height: 7 }}/>
                    <span style={{ fontWeight: 500, fontSize: 14, color: c.typical === null ? MUTED : CREAM, fontVariantNumeric: NUMS }}>{label}</span>
                  </div>

                  <div style={{ textAlign: 'right', fontVariantNumeric: NUMS }}>
                    {c.openAmount > 0 ? (<>
                      <div style={{ fontWeight: 500, fontSize: 14, color: ALERT }}>
                        € {c.openAmount.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div style={{ fontSize: 12.5, color: ALERT, marginTop: 2 }}>scaduto da {c.openDays}gg</div>
                    </>) : (
                      <span style={{ fontSize: 13, color: FAINT }}>—</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {paymentBehaviour.some(c => c.suspect > 0) && (
            <div style={{ fontSize: 12.5, color: ALERT, marginTop: 16, lineHeight: 1.6 }}>
              Alcune rate hanno una scadenza incoerente con la data dell'ordine — quasi sempre un anno
              digitato male. Restano fuori dal calcolo finche' non vengono corrette dal pannello
              pagamenti dell'ordine.
            </div>
          )}

          {paymentBehaviour.some(c => c.unverified > 0) && (
            <div style={{ fontSize: 12.5, color: FAINT, marginTop: 14, lineHeight: 1.6 }}>
              Gli incassi "da verificare" sono registrati, ma la loro data di pagamento vale la scadenza
              copiata dall'archivio precedente, non il giorno in cui i soldi sono arrivati: contarli
              farebbe risultare puntuali tutti i clienti, per costruzione. Si sbloccano recuperando le
              date reali dai movimenti di Doubleu Finance, oppure correggendo "Incassato il" sulla
              singola rata. Da li' in avanti ogni incasso registrato conta da subito.
            </div>
          )}
        </div>
      )}

      {/* ══ Commerciale ══ */}
      <SectionTitle title="Commerciale"/>

      {totalQuotes > 0 && <>
        <div style={s.cardTitle}>Conversione preventivi</div>
        <section style={{...band, marginBottom:20}}>
          <StatCard bare divider label="Preventivi totali" value={totalQuotes} sub="Convertiti + persi + aperti"/>
          <StatCard bare divider label="Convertiti in ordine" value={convertedCount} sub={convertedValue>0?`€ ${convertedValue.toLocaleString('it-IT',{maximumFractionDigits:0})} acquisiti`:'—'}/>
          <StatCard bare divider label="Persi" value={lostCount} sub={lostValue>0?`€ ${lostValue.toLocaleString('it-IT',{maximumFractionDigits:0})} sfumati`:'—'}/>
          <StatCard bare label="Ancora aperti" value={openCount} sub="In attesa di esito"/>
        </section>
        <div style={grid2}>
          <div style={box}>
            <div style={s.cardTitle}>Tasso di conversione</div>
            {decidedCount > 0 ? (<>
              <div style={{display:'flex',alignItems:'center',gap:16,marginBottom:14}}>
                <div style={{...track(8),flex:1,display:'flex'}}>
                  <div style={{width:`${conversionRate}%`,background:BRASS,transition:'width 0.5s'}}/>
                  <div style={{width:`${lostRate}%`,background:STEEL,transition:'width 0.5s'}}/>
                </div>
                <span style={{fontFamily:SERIF,fontSize:30,fontWeight:500,color:CREAM,minWidth:56,textAlign:'right',fontVariantNumeric:NUMS}}>{conversionRate}%</span>
              </div>
              <div style={{display:'flex',gap:20,fontSize:12.5,color:MUTED,flexWrap:'wrap',fontVariantNumeric:NUMS}}>
                <span style={{display:'flex',alignItems:'center',gap:7}}><span style={legendDot(BRASS)}/>{convertedCount} convertiti</span>
                <span style={{display:'flex',alignItems:'center',gap:7}}><span style={legendDot(STEEL)}/>{lostCount} persi</span>
                <span style={{display:'flex',alignItems:'center',gap:7}}><span style={legendDot(FAINT, 0.5)}/>{openCount} aperti (non conteggiati)</span>
              </div>
            </>) : (
              <div style={{fontSize:13,color:MUTED,padding:'8px 0',lineHeight:1.8}}>Nessun preventivo ancora deciso.<br/>Il tasso apparirà quando avrai convertito in ordine o segnato come perso qualche preventivo.</div>
            )}
          </div>
          {lossReasonRows.length > 0 && (
            <div style={box}>
              <div style={s.cardTitle}>Motivi di perdita</div>
              <div style={{display:'flex',flexDirection:'column',gap:14}}>
                {lossReasonRows.map(([reason,count])=>(
                  <div key={reason}>
                    <div style={{display:'flex',justifyContent:'space-between',gap:12,marginBottom:6}}>
                      <span style={{fontSize:13,color:CREAM}}>{reason}</span>
                      <span style={{fontSize:14,fontWeight:500,color:CREAM,fontVariantNumeric:NUMS}}>{count}</span>
                    </div>
                    <div style={track(6)}>
                      <div style={{height:'100%',width:`${Math.round((count/maxLossReason)*100)}%`,background:STEEL,borderRadius:3,transition:'width 0.6s'}}/>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </>}

      <ChannelsAnalytics prospects={prospects} confirmed={confirmed}/>

      {/* ══ Produzione ══ */}
      <SectionTitle title="Produzione" sub="Pezzi degli ordini confermati, per categoria, linea e referenza"/>

      {Object.keys(byCategory).length > 0 && (
        <>
          <div style={{...grid2, marginBottom:20}}>
            <DonutChart data={byCategory} title="Pezzi per categoria"/>
            <BarChart data={byCategory} title="Distribuzione per referenza"/>
          </div>
          <div style={{...grid2, marginBottom:20}}>
            <BarChart data={byLine} title="Pezzi per linea"/>
            <BarChart data={byStatus} title="Pezzi per stato ordine" labelFn={statusLabel} color={STEEL}/>
          </div>
        </>
      )}

      {totalOmaggio>0 && <>
        <div style={{...s.cardTitle, marginTop:28}}>Articoli in omaggio</div>
        <div style={{...grid2, marginBottom:20}}>
          <BarChart data={omaggioByCategory} title="Omaggi per categoria"/>
          <div style={box}>
            <div style={s.cardTitle}>Dettaglio omaggi</div>
            <table style={s.table}>
              <thead>
                <tr><th style={{...th, paddingLeft:0}}>Categoria</th><th style={thR}>Pz omaggio</th><th style={{...thR, paddingRight:0}}>% su prodotti</th></tr>
              </thead>
              <tbody>
                {Object.entries(omaggioByCategory).sort((a,b)=>b[1]-a[1]).map(([cat,om])=>(
                  <tr key={cat}>
                    <td style={{...td, paddingLeft:0}}><span style={neutralChip}>{cat}</span></td>
                    <td style={{...tdR, fontWeight:500}}>{om}</td>
                    <td style={{...tdMutedR, paddingRight:0}}>{byCategory[cat]>0?Math.round(om/byCategory[cat]*100):0}%</td>
                  </tr>
                ))}
                <tr>
                  <td style={{...td, paddingLeft:0, borderBottom:0, fontSize:12, letterSpacing:'0.1em', textTransform:'uppercase', color:FAINT}}>Totale</td>
                  <td style={{...tdR, borderBottom:0, fontWeight:500}}>{totalOmaggio}</td>
                  <td style={{...tdMutedR, borderBottom:0, paddingRight:0}}>{totalPieces>0?Math.round(totalOmaggio/totalPieces*100):0}% del totale</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </>}

      <div style={{...s.cardTitle, marginTop:28}}>Breakdown per referenza</div>
      <div style={tableBox}>
        <table style={{...s.table, minWidth:860}}>
          <thead>
            <tr>
              <th style={{...th, paddingLeft:20}}>Referenza</th><th style={th}>Linea</th><th style={th}>Categoria</th>
              <th style={thR}>Ordini</th><th style={thR}>Pezzi totali</th><th style={thR}>Omaggio</th><th style={{...th, paddingRight:20, width:180}}>% sul totale</th>
            </tr>
          </thead>
          <tbody>
            {(()=>{
            const rows={}
            confirmed.forEach(order=>{
              getAllArticles(order).forEach(art=>{
                const key=art.description
                if(!rows[key]) rows[key]={description:art.description,category:art.category,line:art.line,orders:new Set(),pieces:0,omaggio:0}
                rows[key].orders.add(order.id)
                rows[key].pieces+=artPieceCount(art)
                rows[key].omaggio+=(art.omaggio||0)
              })
            })
            return Object.values(rows).sort((a,b)=>b.pieces-a.pieces).map(row=>(
              <tr key={row.description}>
                <td style={{...tdName, paddingLeft:20}}>{row.description}</td>
                <td style={tdMuted}>{row.line}</td>
                <td style={td}><span style={neutralChip}>{row.category}</span></td>
                <td style={tdR}>{row.orders.size}</td>
                <td style={{...tdR, fontWeight:500}}>{row.pieces}</td>
                <td style={{...tdR, color:row.omaggio>0?CREAM:FAINT}}>{row.omaggio>0?row.omaggio:'—'}</td>
                <td style={{...td, paddingRight:20}}>
                  <div style={{display:'flex',alignItems:'center',gap:10}}>
                    <div style={{...track(4),flex:1}}>
                      <div style={{height:'100%',width:`${Math.round(row.pieces/totalPieces*100)}%`,background:BRASS,borderRadius:2}}/>
                    </div>
                    <span style={{fontSize:12.5,color:MUTED,width:36,textAlign:'right'}}>{Math.round(row.pieces/totalPieces*100)}%</span>
                  </div>
                </td>
              </tr>
            ))
          })()}
          </tbody>
        </table>
      </div>

      {shipments.length > 0 && <SamplesAnalytics shipments={shipments}/>}

      {cancelledCount > 0 && <>
        <SectionTitle title="Ordini annullati" sub="Esclusi da fatturato e pezzi prodotti · tracciati qui come promemoria per migliorare"/>
        <section style={{...band, marginBottom:20}}>
          <StatCard bare divider label="Ordini annullati" value={cancelledCount} sub="Non conteggiati nella produzione"/>
          <StatCard bare label="Valore annullato" value={`€ ${cancelledValue.toLocaleString('it-IT',{maximumFractionDigits:0})}`} sub="Fatturato non realizzato"/>
        </section>
        <div style={box}>
          <div style={s.cardTitle}>Motivi di annullamento</div>
          <div style={{display:'flex',flexDirection:'column'}}>
            {cancelledOrders.map((o, idx)=>(
              <div key={o.id} style={{display:'flex',alignItems:'flex-start',gap:16,padding:'14px 0',borderBottom: idx < cancelledOrders.length - 1 ? `1px solid ${LINE_SOFT}` : 'none'}}>
                <div style={{minWidth:180}}>
                  <div style={{fontWeight:500,fontSize:15,color:CREAM}}>{o.client}</div>
                  <div style={{whiteSpace:'nowrap',fontSize:12.5,color:FAINT,marginTop:3,fontVariantNumeric:NUMS}}>{o.id}{o.cancelDate?` · ${o.cancelDate}`:''}</div>
                </div>
                <div style={{flex:1,fontSize:13,color:(o.cancelReason||'').trim()?CREAM:MUTED,lineHeight:1.6}}>{(o.cancelReason||'').trim()||'Motivo non specificato'}</div>
                <div style={{fontWeight:500,fontSize:14,color:CREAM,whiteSpace:'nowrap',fontVariantNumeric:NUMS}}>€ {orderTotal(o).toLocaleString('it-IT',{maximumFractionDigits:0})}</div>
              </div>
            ))}
          </div>
        </div>
      </>}
    </div>
  )
}
