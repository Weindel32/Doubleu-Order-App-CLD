import { useState, useRef, useEffect } from 'react'
import { GOLD, MUTED, CREAM, CLAY, NAVY, BORDER, SURFACE, GREEN, CLAY_TEXT, GREEN_TEXT } from '../tokens.js'
import { s } from '../tokens.js'
import { getAllArticles, artPieceCount, orderTotal, isConfirmed, isCancelled } from '../utils/helpers.js'
import { clientPaymentDelays, MIN_INCASSI_PER_GIUDIZIO } from '../utils/payments.js'
import { sampleStats, euro, itemOutcome } from '../utils/samples.js'
import { YearlyRevenueCard, TopClubsCard } from '../components/RevenueCards.jsx'
import { CHANNELS, channelLabel, isAiChannel, aiOption } from '../utils/channels.jsx'

const CAT_COLORS = { 'Felpa':CLAY,'T-Shirt':GOLD,'Polo':'#8fbcf0','Short':GREEN,'Giacca':'#f0d47e','Pantalone':MUTED,'Altro':'#c87ae8' }
const LINE_COLORS = { 'Premium':CLAY,'Basic':GOLD,'LS24':'#8fbcf0','WFox':GREEN,'Surfaces':'#b48ee8' }

function BarChart({ data, title, colorFn }) {
  const entries = Object.entries(data).sort((a,b)=>b[1]-a[1])
  const maxVal  = Math.max(...entries.map(e=>e[1]),1)
  return (
    <div style={{...s.card,marginBottom:0}}>
      <div style={s.cardTitle}>{title}</div>
      <div style={{display:'flex',flexDirection:'column',gap:12}}>
        {entries.map(([label,val])=>(
          <div key={label}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:5}}>
              <span style={{fontSize:11,color:CREAM,letterSpacing:1}}>{label}</span>
              <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:GOLD}}>{val} <span style={{fontSize:11,color:MUTED}}>pz</span></span>
            </div>
            <div style={{height:6,background:'rgba(255,255,255,0.1)',borderRadius:3,overflow:'hidden'}}>
              <div style={{height:'100%',width:`${Math.round((val/maxVal)*100)}%`,background:colorFn?colorFn(label):`linear-gradient(90deg,${GOLD},${CLAY})`,borderRadius:3,transition:'width 0.6s'}}/>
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
  const BAR_H = 120

  // Oldest year = most muted, newest = most prominent (gold gradient)
  const PALETTE = [
    { bar: 'rgba(90,140,210,0.75)', dot: '#5a8cd2', opacity: 1 },
    { bar: '#4db8c8',               dot: '#4db8c8', opacity: 0.9 },
    { bar: `linear-gradient(180deg,${CLAY},${GOLD})`, dot: GOLD, opacity: 1 },
  ]
  const getStyle = (year) => PALETTE[Math.max(0, PALETTE.length - years.length + years.indexOf(year))]

  const barW = years.length === 1 ? 14 : years.length === 2 ? 9 : 7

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

  return (
    <div style={{...s.card, marginBottom: 20, position: 'relative'}} ref={containerRef}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 20}}>
        <div style={s.cardTitle}>Fatturato Mensile</div>
        <div style={{display:'flex', gap: 16, alignItems:'center'}}>
          {years.map(year => {
            const st = getStyle(year)
            return (
              <span key={year} style={{display:'flex', alignItems:'center', gap:5, fontSize:11, color:MUTED, letterSpacing:2}}>
                <span style={{display:'inline-block', width:8, height:8, borderRadius:1, background:st.dot}}/>
                {year}
              </span>
            )
          })}
        </div>
      </div>
      <div style={{display:'grid', gridTemplateColumns:'repeat(12,1fr)', gap:6}}>
        {MONTHS.map((m, i) => {
          const hasData = years.some(y => monthlyByYear[y][i] > 0)
          const tipLines = [m]
          years.forEach(y => { const v = monthlyByYear[y][i]; if (v > 0) tipLines.push(`${y}: € ${v.toLocaleString('it-IT',{maximumFractionDigits:0})}`) })
          return (
            <div
              key={m}
              role="button"
              style={{display:'flex', flexDirection:'column', alignItems:'center', gap:4, cursor: hasData ? 'pointer' : 'default'}}
              onClick={e => { if (hasData) handleTap(e, tipLines.join('\n')) }}
            >
              <div style={{display:'flex', alignItems:'flex-end', gap: years.length > 1 ? 2 : 0, height: BAR_H}}>
                {years.map(year => {
                  const val = monthlyByYear[year][i]
                  const h = val > 0 ? Math.max(Math.round((val/maxVal)*BAR_H), 3) : 1
                  const st = getStyle(year)
                  return (
                    <div
                      key={year}
                      onMouseEnter={e => { if (val > 0) showTip(e, `${year}: € ${val.toLocaleString('it-IT',{maximumFractionDigits:0})}`) }}
                      onMouseLeave={hideTip}
                      style={{
                        width: barW, height: h,
                        background: val > 0 ? st.bar : 'rgba(255,255,255,0.08)',
                        opacity: val > 0 ? st.opacity : 1,
                        borderRadius:'2px 2px 0 0', alignSelf:'flex-end', transition:'height 0.5s',
                      }}
                    />
                  )
                })}
              </div>
              <span style={{fontSize:10, color:MUTED, letterSpacing:1, textTransform:'uppercase'}}>{m}</span>
            </div>
          )
        })}
      </div>
      {tooltip && (
        <div style={{
          position: 'absolute', left: tooltip.x, top: Math.max(tooltip.y - 48, 8),
          transform: 'translateX(-50%)', background: 'rgba(10,18,40,0.95)',
          border: `1px solid ${BORDER}`, borderRadius: 4, padding: '6px 12px',
          fontSize: 11, color: CREAM, letterSpacing: 0.5, whiteSpace: 'pre',
          lineHeight: 1.7, pointerEvents: 'none', zIndex: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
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
  const colors  = [GOLD,CLAY,'#8fbcf0',GREEN,'#f0d47e',MUTED,'#c87ae8']
  const r=56,cx=70,cy=70; let cumAngle=-90

  const arcs = entries.map(([label,val],i)=>{
    const pct=val/total, angle=pct*360, start=cumAngle; cumAngle+=angle
    const startRad=(start*Math.PI)/180, endRad=((start+angle)*Math.PI)/180
    const x1=cx+r*Math.cos(startRad),y1=cy+r*Math.sin(startRad)
    const x2=cx+r*Math.cos(endRad),y2=cy+r*Math.sin(endRad)
    return {label,val,pct,color:colors[i%colors.length],d:`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${angle>180?1:0} 1 ${x2} ${y2} Z`}
  })

  return (
    <div style={{...s.card,marginBottom:0}}>
      <div style={s.cardTitle}>{title}</div>
      <div style={{display:'flex',gap:28,alignItems:'center',flexWrap:'wrap'}}>
        <svg width="140" height="140" style={{flexShrink:0}}>
          {arcs.map((arc,i)=><path key={i} d={arc.d} fill={arc.color} opacity={0.85}/>)}
          <circle cx={cx} cy={cy} r={r-20} fill={NAVY}/>
          <text x={cx} y={cy-6} textAnchor="middle" fill={CREAM} fontSize="20" fontFamily="Cormorant Garamond,serif" fontWeight="300">{total}</text>
          <text x={cx} y={cy+10} textAnchor="middle" fill={MUTED} fontSize="8" fontFamily="Josefin Sans,sans-serif" letterSpacing="2">PEZZI</text>
        </svg>
        <div style={{flex:1,display:'flex',flexDirection:'column',gap:8}}>
          {arcs.map((arc,i)=>(
            <div key={i} style={{display:'flex',alignItems:'center',gap:10}}>
              <div style={{width:8,height:8,borderRadius:'50%',background:arc.color,flexShrink:0}}/>
              <span style={{fontSize:11,color:CREAM,flex:1}}>{arc.label}</span>
              <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:GOLD}}>{arc.val}</span>
              <span style={{fontSize:11,color:MUTED,width:32,textAlign:'right'}}>{Math.round(arc.pct*100)}%</span>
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
      <div style={s.divider}/>
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:CREAM,letterSpacing:2,marginBottom:20}}>Campionature</div>

      <div style={s.grid4}>
        <div style={s.statCard(false)}>
          <div style={s.statLabel}>Invii</div>
          <div style={s.statValue}>{stats.count}</div>
          <div style={s.statSub}>{stats.pieces} pezzi</div>
        </div>
        <div style={s.statCard(true)}>
          <div style={{...s.statLabel, color:'rgba(255,255,255,0.6)'}}>Investito</div>
          <div style={s.statValue}>{euro(stats.invested)}</div>
          <div style={{...s.statSub, color:'rgba(255,255,255,0.75)'}}>Merce non rientrata + spedizioni</div>
        </div>
        <div style={s.statCard(false)}>
          <div style={s.statLabel}>Conversione</div>
          <div style={s.statValue}>{stats.conversion === null ? '—' : `${stats.conversion.toFixed(0)}%`}</div>
          <div style={s.statSub}>{stats.converted} diventati ordine</div>
        </div>
        <div style={s.statCard(false)}>
          <div style={s.statLabel}>Ancora Aperti</div>
          <div style={s.statValue}>{stats.open}</div>
          <div style={s.statSub}>{stats.toFollowUp} da sollecitare</div>
        </div>
      </div>

      {articles.length > 0 && (
        <div style={{...s.card, marginTop:16}}>
          <div style={s.cardTitle}>Articoli Più Campionati</div>
          <table style={s.table}>
            <thead>
              <tr>{['Articolo','Codice','Pezzi inviati','Invii','Diventati ordine'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {articles.map(a => (
                <tr key={a.key}>
                  <td style={{...s.td, fontFamily:"'Cormorant Garamond',serif", fontSize:17}}>{a.key}</td>
                  <td style={{...s.td, color:MUTED, fontSize:11, letterSpacing:1}}>{a.sp || '—'}</td>
                  <td style={{...s.td, fontFamily:"'Cormorant Garamond',serif", fontSize:20, color:GOLD}}>{a.pieces}</td>
                  <td style={{...s.td, textAlign:'center'}}>{a.sent}</td>
                  <td style={{...s.td, fontFamily:"'Cormorant Garamond',serif", fontSize:18, color: a.won > 0 ? GREEN : MUTED}}>
                    {a.won > 0 ? a.won : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
      <div style={s.divider}/>
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:GOLD,letterSpacing:2,marginBottom:20}}>Canali di Acquisizione</div>
      <table style={{...s.table,marginBottom:0}}>
        <thead>
          <tr>{['Canale','Prospect','Diventati clienti','Conversione','Fatturato','Medio per cliente'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {list.map(r => (
            <tr key={(r.sub ? 'sub-' : '') + (r.channel || 'none')}>
              <td style={{...s.td,fontSize:r.sub?12:13,paddingLeft:r.sub?28:undefined,color:r.total?GOLD:(r.sub?MUTED:(r.channel?CREAM:MUTED))}}>
                {r.total ? 'IA (totale)' : r.sub ? `↳ ${aiOption(r.channel)}` : r.channel ? channelLabel(r.channel) : 'non indicato'}
              </td>
              <td style={{...s.td,fontSize:13}}>{r.leads}</td>
              <td style={{...s.td,fontSize:13}}>{r.clients}</td>
              <td style={{...s.td,fontSize:13,color:MUTED}}>{Math.round(r.clients / r.leads * 100)}%</td>
              <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:GOLD}}>{eur(r.revenue)}</td>
              <td style={{...s.td,fontSize:13,color:MUTED}}>{r.clients ? eur(r.revenue / r.clients) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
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

  const deliveryPerf = (() => {
    const consegnati = orders.filter(o => o.status === 'CONSEGNATO' && o.deliveryDate && o.actualDeliveryDate)
    if (consegnati.length === 0) return null
    const delays = consegnati.map(o => {
      const prevista = parseItalianDate(o.deliveryDate)
      const reale    = parseItalianDate(o.actualDeliveryDate)
      if (!prevista || !reale) return null
      return Math.round((reale - prevista) / 86400000)
    }).filter(d => d !== null)
    if (delays.length === 0) return null
    const avg       = Math.round(delays.reduce((s, d) => s + d, 0) / delays.length)
    const onTime    = delays.filter(d => d <= 0).length
    const mild      = delays.filter(d => d > 0 && d <= 10).length
    const severe    = delays.filter(d => d > 10).length
    return { avg, onTime, mild, severe, total: delays.length }
  })()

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
        <div style={s.pageTitle}>Analytics</div>
        <div style={s.pageSub}>Produzione · pezzi e referenze</div>
        <div style={{textAlign:'center',padding:'80px 0',color:MUTED}}>
          <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:28,marginBottom:12}}>Nessun dato ancora</div>
          <div style={{fontSize:11,letterSpacing:1}}>I grafici appariranno una volta inseriti gli ordini</div>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div style={s.pageTitle}>Analytics</div>
      <div style={s.pageSub}>Produzione · pezzi e referenze</div>

      <div style={s.grid4}>
        {[
          {label:'Pezzi Totali Prodotti',value:totalPieces,sub:'Ordini confermati+'},
          {label:'Pezzi in Omaggio',value:totalOmaggio,sub:totalPieces>0?`${Math.round(totalOmaggio/totalPieces*100)}% sul totale`:'—',highlight:totalOmaggio>0},
          {label:'Categorie Attive',value:Object.keys(byCategory).length},
          {label:'Categoria Top',value:Object.entries(byCategory).sort((a,b)=>b[1]-a[1])[0]?.[0]||'—',sub:`${Object.entries(byCategory).sort((a,b)=>b[1]-a[1])[0]?.[1]||0} pz`},
        ].map(item=>(
          <div key={item.label} style={{...s.statCard(false),border:item.highlight?`1px solid rgba(196,98,58,0.45)`:undefined}}>
            <div style={{...s.statLabel,color:item.highlight?CLAY:MUTED}}>{item.label}</div>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:item.value?.toString().length>4?22:34,fontWeight:300,color:item.highlight?CLAY:CREAM,lineHeight:1}}>{item.value}</div>
            {item.sub&&<div style={s.statSub}>{item.sub}</div>}
          </div>
        ))}
      </div>

      {/* Spostati dalla Dashboard: andamento per anno e migliori club */}
      <div style={{ marginTop: 16 }}>
        <YearlyRevenueCard orders={orders}/>
        <TopClubsCard orders={orders}/>
      </div>

      {deliveryPerf && (() => {
        const perfColor = deliveryPerf.avg <= 0 ? GREEN : deliveryPerf.avg <= 10 ? CLAY : '#ff8585'
        const avgLabel  = deliveryPerf.avg < 0 ? `${Math.abs(deliveryPerf.avg)}gg anticipo` : deliveryPerf.avg === 0 ? 'puntuale' : `+${deliveryPerf.avg}gg ritardo`
        return (
          <div style={{ ...s.card, border: `1px solid ${perfColor}33`, marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <div style={{ fontSize: 11, letterSpacing: 2, color: MUTED, marginBottom: 6 }}>PERFORMANCE CONSEGNE</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                  <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 42, fontWeight: 300, color: perfColor, lineHeight: 1 }}>
                    {avgLabel}
                  </div>
                </div>
                <div style={{ fontSize: 11, color: MUTED, marginTop: 6 }}>media su {deliveryPerf.total} ordini consegnati</div>
              </div>
              <div style={{ display: 'flex', gap: 24 }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 28, color: GREEN_TEXT, lineHeight: 1 }}>{deliveryPerf.onTime}</div>
                  <div style={{ fontSize: 11, letterSpacing: 1, color: MUTED, marginTop: 4 }}>✓ puntuali</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 28, color: CLAY_TEXT, lineHeight: 1 }}>{deliveryPerf.mild}</div>
                  <div style={{ fontSize: 11, letterSpacing: 1, color: MUTED, marginTop: 4 }}>1–10gg ritardo</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 28, color: '#ff8585', lineHeight: 1 }}>{deliveryPerf.severe}</div>
                  <div style={{ fontSize: 11, letterSpacing: 1, color: MUTED, marginTop: 4 }}>+10gg ritardo</div>
                </div>
                {transitPerf && (
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 28, color: CREAM, lineHeight: 1 }}>{transitPerf.avg}gg</div>
                    <div style={{ fontSize: 11, letterSpacing: 1, color: MUTED, marginTop: 4 }}>transito medio · {transitPerf.total} ord.</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })()}

      {paymentBehaviour.length > 0 && (
        <div style={{ ...s.card, marginBottom: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: 2, color: MUTED, marginBottom: 4 }}>PUNTUALITA' DI PAGAMENTO</div>
          <div style={{ fontSize: 11, color: MUTED, opacity: 0.8, marginBottom: 18 }}>
            A sinistra come ha pagato in passato, a destra quanto deve adesso. Sono due cose diverse.
            Il ritardo storico e' la mediana: un solo pagamento fuori scala non riscrive il giudizio.
          </div>

          {/* Intestazioni: senza, un ritardo storico e un credito scaduto si
              leggono come se parlassero dello stesso pagamento. */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px 210px', gap: 16, alignItems: 'end', paddingBottom: 8, borderBottom: `1px solid ${BORDER}` }}>
            <div/>
            <div style={{ fontSize: 10, letterSpacing: 2, color: MUTED, opacity: 0.75, textAlign: 'right' }}>STORICO INCASSI</div>
            <div style={{ fontSize: 10, letterSpacing: 2, color: MUTED, opacity: 0.75, textAlign: 'right' }}>APERTO OGGI</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {paymentBehaviour.map(c => {
              const tone = c.typical === null ? MUTED
                : c.typical <= 0 ? GREEN : c.typical <= 10 ? GOLD : c.typical <= 30 ? CLAY : '#ff8585'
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
                <div key={c.name} style={{ display: 'grid', gridTemplateColumns: '1fr 150px 210px', gap: 16, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 17, color: CREAM, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                    <div style={{ fontSize: 11, color: MUTED, letterSpacing: 1, marginTop: 3 }}>{sotto}</div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: tone, flexShrink: 0, opacity: c.typical === null ? 0.35 : 1 }}/>
                    <span style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: c.typical === null ? 15 : 21, color: tone, opacity: c.typical === null ? 0.6 : 1 }}>{label}</span>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    {c.openAmount > 0 ? (<>
                      <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 17, color: '#ff8585' }}>
                        € {c.openAmount.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div style={{ fontSize: 11, color: '#ff8585', letterSpacing: 1, marginTop: 2 }}>scaduto da {c.openDays}gg</div>
                    </>) : (
                      <span style={{ fontSize: 12, color: MUTED, opacity: 0.4 }}>—</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {paymentBehaviour.some(c => c.suspect > 0) && (
            <div style={{ fontSize: 11, color: CLAY_TEXT, letterSpacing: 1, marginTop: 14, lineHeight: 1.6 }}>
              Alcune rate hanno una scadenza incoerente con la data dell'ordine — quasi sempre un anno
              digitato male. Restano fuori dal calcolo finche' non vengono corrette dal pannello
              pagamenti dell'ordine.
            </div>
          )}

          {paymentBehaviour.some(c => c.unverified > 0) && (
            <div style={{ fontSize: 11, color: MUTED, letterSpacing: 1, marginTop: 14, lineHeight: 1.6, opacity: 0.8 }}>
              Gli incassi "da verificare" sono registrati, ma la loro data di pagamento vale la scadenza
              copiata dall'archivio precedente, non il giorno in cui i soldi sono arrivati: contarli
              farebbe risultare puntuali tutti i clienti, per costruzione. Si sbloccano recuperando le
              date reali dai movimenti di Doubleu Finance, oppure correggendo "Incassato il" sulla
              singola rata. Da li' in avanti ogni incasso registrato conta da subito.
            </div>
          )}
        </div>
      )}

      <div style={s.divider}/>

      <MonthlyRevenueChart monthlyByYear={monthlyByYear}/>

      {/* ── Revenue split section ── */}
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:CREAM,letterSpacing:2,marginBottom:20}}>Fatturato per Tipo Ordine</div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:16,marginBottom:20}}>
        {[
          {label:'Fatturato Totale',    value:totalRevenue,  color:GOLD},
          {label:'Istituzionale',       value:istituzionale, color:CREAM,  pct:pctIst},
          {label:'Soci / Shop',         value:sociShop,      color:'#8fbcf0', pct:pctSoci},
        ].map(item=>(
          <div key={item.label} style={{background:'rgba(255,255,255,0.05)',border:`1px solid ${BORDER}`,borderRadius:8,padding:'16px 20px'}}>
            <div style={{fontSize:11,letterSpacing:2,color:MUTED,marginBottom:6}}>{item.label}</div>
            <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:26,color:item.color,lineHeight:1}}>
              € {item.value.toLocaleString('it-IT',{minimumFractionDigits:2, maximumFractionDigits:2})}
            </div>
            {item.pct!==undefined && <div style={{fontSize:11,color:MUTED,marginTop:4}}>{item.pct}% sul totale</div>}
          </div>
        ))}
      </div>
      {totalRevenue>0 && (
        <div style={{marginBottom:8}}>
          <div style={{display:'flex',justifyContent:'space-between',marginBottom:6}}>
            <span style={{fontSize:11,letterSpacing:2,color:MUTED}}>SPLIT FATTURATO</span>
            <span style={{fontSize:11,color:MUTED}}>{pctIst}% Istituzionale · {pctSoci}% Soci/Shop</span>
          </div>
          <div style={{height:8,background:'rgba(255,255,255,0.1)',borderRadius:4,overflow:'hidden',display:'flex',marginBottom:24}}>
            <div style={{width:`${pctIst}%`,background:GOLD,transition:'width 0.4s'}}/>
            <div style={{width:`${pctSoci}%`,background:'#8fbcf0',opacity:0.7,transition:'width 0.4s'}}/>
          </div>
        </div>
      )}
      {clientSplitRows.length>0 && (
        <table style={{...s.table,marginBottom:0}}>
          <thead>
            <tr>{['Club','Istituzionale','Soci / Shop','Totale','Mix Soci'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {clientSplitRows.map(c=>(
              <tr key={c.name}>
                <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:17}}>{c.name}</td>
                <td style={{...s.td,fontSize:13,color:MUTED}}>{c.ist>0?`€ ${c.ist.toLocaleString('it-IT',{maximumFractionDigits:0})}`:'—'}</td>
                <td style={{...s.td,fontSize:13,color:'#8fbcf0'}}>{c.soci>0?`€ ${c.soci.toLocaleString('it-IT',{maximumFractionDigits:0})}`:'—'}</td>
                <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:GOLD}}>€ {c.total.toLocaleString('it-IT',{maximumFractionDigits:0})}</td>
                <td style={s.td}>
                  <div style={{display:'flex',alignItems:'center',gap:8}}>
                    <div style={{flex:1,height:4,background:'rgba(255,255,255,0.1)',borderRadius:2,overflow:'hidden',display:'flex'}}>
                      <div style={{width:`${c.total>0?Math.round(c.ist/c.total*100):0}%`,background:GOLD}}/>
                      <div style={{width:`${c.total>0?Math.round(c.soci/c.total*100):0}%`,background:'#8fbcf0',opacity:0.7}}/>
                    </div>
                    <span style={{fontSize:11,color:MUTED,whiteSpace:'nowrap'}}>{c.total>0?Math.round(c.soci/c.total*100):0}% Soci</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <ChannelsAnalytics prospects={prospects} confirmed={confirmed}/>

      <div style={s.divider}/>

      {Object.keys(byCategory).length > 0 && (
        <>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:20,marginBottom:20}}>
            <DonutChart data={byCategory} title="Pezzi per Categoria"/>
            <BarChart data={byCategory} title="Distribuzione per Referenza" colorFn={l=>CAT_COLORS[l]||MUTED}/>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:20,marginBottom:20}}>
            <BarChart data={byLine} title="Pezzi per Linea" colorFn={l=>LINE_COLORS[l]||GOLD}/>
            <BarChart data={byStatus} title="Pezzi per Stato Ordine" colorFn={()=>`linear-gradient(90deg,${GOLD},rgba(184,150,90,0.52))`}/>
          </div>
        </>
      )}

      {totalOmaggio>0 && <>
        <div style={s.divider}/>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:CLAY_TEXT,letterSpacing:2,marginBottom:20}}>Articoli in Omaggio</div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:20,marginBottom:20}}>
          <BarChart data={omaggioByCategory} title="Omaggi per Categoria" colorFn={l=>CAT_COLORS[l]||CLAY}/>
          <div style={{...s.card,marginBottom:0}}>
            <div style={s.cardTitle}>Dettaglio Omaggi</div>
            <table style={{width:'100%',borderCollapse:'collapse'}}>
              <thead>
                <tr>
                  {['Categoria','Pz Omaggio','% su prodotti'].map(h=><th key={h} style={{...s.th,textAlign:'left'}}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {Object.entries(omaggioByCategory).sort((a,b)=>b[1]-a[1]).map(([cat,om])=>(
                  <tr key={cat}>
                    <td style={s.td}><span style={{display:'inline-block',padding:'2px 8px',borderRadius:2,fontSize:11,letterSpacing:2,background:`${CAT_COLORS[cat]||CLAY}22`,color:CAT_COLORS[cat]||CLAY,border:`1px solid ${CAT_COLORS[cat]||CLAY}44`}}>{cat}</span></td>
                    <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:20,color:CLAY_TEXT}}>{om}</td>
                    <td style={s.td}><span style={{fontSize:11,color:MUTED}}>{byCategory[cat]>0?Math.round(om/byCategory[cat]*100):0}%</span></td>
                  </tr>
                ))}
                <tr>
                  <td style={{...s.td,fontWeight:700,fontSize:11,letterSpacing:2,color:MUTED}}>TOTALE</td>
                  <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:CLAY_TEXT}}>{totalOmaggio}</td>
                  <td style={{...s.td,fontSize:11,color:MUTED}}>{totalPieces>0?Math.round(totalOmaggio/totalPieces*100):0}% del totale</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </>}

      {totalQuotes > 0 && <>
        <div style={s.divider}/>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:CLAY_TEXT,letterSpacing:2,marginBottom:20}}>Conversione Preventivi</div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr',gap:16,marginBottom:24}}>
          {[
            {label:'Preventivi Totali',    value:totalQuotes,     color:CREAM,     sub:'Convertiti + persi + aperti'},
            {label:'Convertiti in Ordine', value:convertedCount,  color:GREEN_TEXT,     sub:convertedValue>0?`€ ${convertedValue.toLocaleString('it-IT',{maximumFractionDigits:0})} acquisiti`:'—'},
            {label:'Persi',                value:lostCount,       color:'#ff8585', sub:lostValue>0?`€ ${lostValue.toLocaleString('it-IT',{maximumFractionDigits:0})} sfumati`:'—'},
            {label:'Ancora Aperti',        value:openCount,       color:CLAY_TEXT,      sub:'In attesa di esito'},
          ].map(item=>(
            <div key={item.label} style={{background:'rgba(255,255,255,0.05)',border:`1px solid ${BORDER}`,borderRadius:8,padding:'20px 24px'}}>
              <div style={{fontSize:12,letterSpacing:1,color:MUTED,marginBottom:10,textTransform:'uppercase'}}>{item.label}</div>
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:40,color:item.color,lineHeight:1}}>{item.value}</div>
              {item.sub && <div style={{fontSize:12,color:MUTED,marginTop:8}}>{item.sub}</div>}
            </div>
          ))}
        </div>
        <div style={{display:'grid',gridTemplateColumns:lossReasonRows.length>0?'1fr 1fr':'1fr',gap:20,marginBottom:20}}>
          <div style={{...s.card,marginBottom:0}}>
            <div style={s.cardTitle}>Tasso di Conversione</div>
            {decidedCount > 0 ? (<>
              <div style={{display:'flex',alignItems:'center',gap:16,marginBottom:12}}>
                <div style={{flex:1,height:10,background:'rgba(255,255,255,0.1)',borderRadius:5,overflow:'hidden',display:'flex'}}>
                  <div style={{width:`${conversionRate}%`,background:GREEN,borderRadius:5,transition:'width 0.5s'}}/>
                  <div style={{width:`${lostRate}%`,background:'rgba(239,68,68,0.5)',transition:'width 0.5s'}}/>
                </div>
                <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:24,color:conversionRate>=50?GREEN:'#ff8585',minWidth:50}}>{conversionRate}%</span>
              </div>
              <div style={{display:'flex',gap:24,fontSize:12,color:MUTED,flexWrap:'wrap'}}>
                <span><span style={{color:GREEN_TEXT}}>■</span> {convertedCount} convertiti</span>
                <span><span style={{color:'#ff8585'}}>■</span> {lostCount} persi</span>
                <span><span style={{color:CLAY_TEXT}}>■</span> {openCount} aperti (non conteggiati)</span>
              </div>
            </>) : (
              <div style={{fontSize:13,color:MUTED,padding:'8px 0',lineHeight:1.8}}>Nessun preventivo ancora deciso.<br/>Il tasso apparirà quando avrai convertito in ordine o segnato come perso qualche preventivo.</div>
            )}
          </div>
          {lossReasonRows.length > 0 && (
            <div style={{...s.card,marginBottom:0}}>
              <div style={s.cardTitle}>Motivi di Perdita</div>
              <div style={{display:'flex',flexDirection:'column',gap:12}}>
                {lossReasonRows.map(([reason,count])=>(
                  <div key={reason}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:6}}>
                      <span style={{fontSize:13,color:CREAM,letterSpacing:0.5}}>{reason}</span>
                      <span style={{fontFamily:"'Cormorant Garamond',serif",fontSize:20,color:'#ff8585'}}>{count}</span>
                    </div>
                    <div style={{height:6,background:'rgba(255,255,255,0.1)',borderRadius:3,overflow:'hidden'}}>
                      <div style={{height:'100%',width:`${Math.round((count/maxLossReason)*100)}%`,background:'rgba(239,68,68,0.6)',borderRadius:3,transition:'width 0.6s'}}/>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </>}

      {cancelledCount > 0 && <>
        <div style={s.divider}/>
        <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:'#a3abba',letterSpacing:2,marginBottom:20}}>Ordini Annullati</div>
        <div style={{fontSize:11,color:MUTED,marginBottom:20,letterSpacing:0.5}}>Esclusi da fatturato e pezzi prodotti · tracciati qui come promemoria per migliorare</div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:24}}>
          {[
            {label:'Ordini Annullati', value:cancelledCount,  color:'#a3abba', sub:'Non conteggiati nella produzione'},
            {label:'Valore Annullato', value:`€ ${cancelledValue.toLocaleString('it-IT',{maximumFractionDigits:0})}`, color:'#ff8585', sub:'Fatturato non realizzato'},
          ].map(item=>(
            <div key={item.label} style={{background:'rgba(255,255,255,0.05)',border:`1px solid ${BORDER}`,borderRadius:8,padding:'20px 24px'}}>
              <div style={{fontSize:12,letterSpacing:1,color:MUTED,marginBottom:10,textTransform:'uppercase'}}>{item.label}</div>
              <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:36,color:item.color,lineHeight:1}}>{item.value}</div>
              {item.sub && <div style={{fontSize:12,color:MUTED,marginTop:8}}>{item.sub}</div>}
            </div>
          ))}
        </div>
        <div style={{...s.card,marginBottom:0}}>
          <div style={s.cardTitle}>Motivi di Annullamento</div>
          <div style={{display:'flex',flexDirection:'column',gap:2}}>
            {cancelledOrders.map(o=>(
              <div key={o.id} style={{display:'flex',alignItems:'flex-start',gap:12,padding:'10px 0',borderBottom:'1px solid rgba(255,255,255,0.08)'}}>
                <div style={{minWidth:150}}>
                  <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:CREAM}}>{o.client}</div>
                  <div style={{fontSize:11,color:MUTED,letterSpacing:1}}>{o.id}{o.cancelDate?` · ${o.cancelDate}`:''}</div>
                </div>
                <div style={{flex:1,fontSize:12,color:(o.cancelReason||'').trim()?CREAM:MUTED,lineHeight:1.5}}>{(o.cancelReason||'').trim()||'Motivo non specificato'}</div>
                <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:16,color:'#ff8585',whiteSpace:'nowrap'}}>€ {orderTotal(o).toLocaleString('it-IT',{maximumFractionDigits:0})}</div>
              </div>
            ))}
          </div>
        </div>
      </>}

      {shipments.length > 0 && <SamplesAnalytics shipments={shipments}/>}

      <div style={s.divider}/>
      <div style={{fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:CREAM,letterSpacing:2,marginBottom:20}}>Breakdown per Referenza</div>
      <table style={s.table}>
        <thead>
          <tr>{['Referenza','Linea','Categoria','Ordini','Pezzi Totali','Omaggio','% sul totale'].map(h=><th key={h} style={s.th}>{h}</th>)}</tr>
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
                <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:17}}>{row.description}</td>
                <td style={{...s.td,color:MUTED,fontSize:11}}>{row.line}</td>
                <td style={s.td}><span style={{display:'inline-block',padding:'2px 8px',borderRadius:2,fontSize:11,letterSpacing:2,background:`${CAT_COLORS[row.category]||GOLD}22`,color:CAT_COLORS[row.category]||GOLD,border:`1px solid ${CAT_COLORS[row.category]||GOLD}44`}}>{row.category}</span></td>
                <td style={{...s.td,textAlign:'center'}}>{row.orders.size}</td>
                <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:22,color:GOLD}}>{row.pieces}</td>
                <td style={{...s.td,fontFamily:"'Cormorant Garamond',serif",fontSize:18,color:row.omaggio>0?CLAY:MUTED}}>{row.omaggio>0?row.omaggio:'—'}</td>
                <td style={s.td}>
                  <div style={{display:'flex',alignItems:'center',gap:10}}>
                    <div style={{flex:1,height:4,background:'rgba(255,255,255,0.1)',borderRadius:2}}>
                      <div style={{height:'100%',width:`${Math.round(row.pieces/totalPieces*100)}%`,background:CAT_COLORS[row.category]||GOLD,borderRadius:2}}/>
                    </div>
                    <span style={{fontSize:11,color:MUTED,width:32}}>{Math.round(row.pieces/totalPieces*100)}%</span>
                  </div>
                </td>
              </tr>
            ))
          })()}
        </tbody>
      </table>
    </div>
  )
}
