import { useState, useRef, useEffect } from 'react'
import { MUTED, CREAM, SURFACE, BRASS, STEEL, RAISED, LINE, LINE_SOFT, LINE_STRONG, FAINT, SANS, SERIF, NUMS } from '../tokens.js'
import { SectionHead, labelCaps } from './ui.jsx'
import { orderTotal, getAllArticles, artPieceCount, isConfirmed } from '../utils/helpers.js'

function fmt(n) {
  return '€' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

const panel = { background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14 }
const track = (h) => ({ height: h, background: RAISED, borderRadius: h / 2, overflow: 'hidden' })
const legendDot = (c, o = 1) => ({ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: c, opacity: o })

function MonthlyChart({ monthlyByYear }) {
  const MONTHS = ['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic']
  const [tooltip, setTooltip] = useState(null)
  const containerRef = useRef(null)
  const hideTimer = useRef(null)

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current) }, [])

  const years = Object.keys(monthlyByYear).map(Number).sort()
  if (years.length === 0) return null

  const maxVal = Math.max(...years.flatMap(y => monthlyByYear[y]), 1)
  const BAR_H = 100

  // Serie come sul desktop: anno in corso BRASS, precedente STEEL, il piu' vecchio FAINT.
  const PALETTE = [
    { bar: FAINT, dot: FAINT, opacity: 0.55 },
    { bar: STEEL, dot: STEEL, opacity: 1 },
    { bar: BRASS, dot: BRASS, opacity: 1 },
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
    <div style={{ ...panel, padding: '16px', position: 'relative' }} ref={containerRef}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {years.map(year => {
            const st = getStyle(year)
            return (
              <span key={year} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: MUTED, fontVariantNumeric: NUMS }}>
                <span style={legendDot(st.dot, st.opacity)} />
                {year}
              </span>
            )
          })}
        </div>
      </div>
      <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(12,1fr)', gap: 4 }}>
        {/* Griglia orizzontale in LINE: cima e meta' dell'area barre */}
        {[0, BAR_H / 2].map(t => <div key={t} aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: t, height: 1, background: LINE, pointerEvents: 'none' }}/>)}
        {MONTHS.map((m, i) => {
          const hasData = years.some(y => monthlyByYear[y][i] > 0)
          const tipLines = [m]
          years.forEach(y => { const v = monthlyByYear[y][i]; if (v > 0) tipLines.push(`${y}: € ${v.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`) })
          return (
            <div
              key={m}
              role="button"
              data-month={m}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, cursor: hasData ? 'pointer' : 'default', minHeight: 44 }}
              onClick={e => { if (hasData) handleTap(e, tipLines.join('\n')) }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: years.length > 1 ? 1 : 0, height: BAR_H, borderBottom: `1px solid ${LINE_STRONG}`, width: '100%', justifyContent: 'center' }}>
                {years.map(year => {
                  const val = monthlyByYear[year][i]
                  const h = val > 0 ? Math.max(Math.round((val / maxVal) * BAR_H), 3) : 1
                  const st = getStyle(year)
                  return (
                    <div
                      key={year}
                      onMouseEnter={e => { if (val > 0) showTip(e, `${year}: € ${val.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`) }}
                      onMouseLeave={hideTip}
                      style={{
                        width: barW, height: h,
                        background: val > 0 ? st.bar : 'transparent',
                        opacity: val > 0 ? st.opacity : 1,
                        borderRadius: '2px 2px 0 0', alignSelf: 'flex-end', transition: 'height 0.5s',
                      }}
                    />
                  )
                })}
              </div>
              <span style={{ fontSize: 12, color: FAINT }}>{m}</span>
            </div>
          )
        })}
      </div>
      {tooltip && (
        <div style={{
          position: 'absolute', left: tooltip.x, top: Math.max(tooltip.y - 48, 8),
          transform: 'translateX(-50%)', background: RAISED,
          border: `1px solid ${LINE_STRONG}`, borderRadius: 8, padding: '6px 12px',
          fontSize: 13, color: CREAM, whiteSpace: 'pre', fontVariantNumeric: NUMS,
          lineHeight: 1.7, pointerEvents: 'none', zIndex: 10,
        }}>
          {tooltip.text}
        </div>
      )}
    </div>
  )
}

export default function MobileAnalytics({ orders }) {
  const confirmed = orders.filter(isConfirmed)

  const monthlyByYear = {}
  confirmed.forEach(o => {
    if (!o.date) return
    const parts = o.date.split('/')
    if (parts.length < 3) return
    const month = parseInt(parts[1]) - 1
    const year = parseInt(parts[2])
    if (month < 0 || month > 11 || isNaN(year) || year < 2000 || year > 2100) return
    if (!monthlyByYear[year]) monthlyByYear[year] = Array(12).fill(0)
    monthlyByYear[year][month] += orderTotal(o)
  })

  const currentYear = new Date().getFullYear()
  const currentYearRevenue = (monthlyByYear[currentYear] || []).reduce((s, v) => s + v, 0)

  const currentYearOrders = confirmed.filter(o => {
    if (!o.date) return false
    const parts = o.date.split('/')
    return parts.length >= 3 && parseInt(parts[2]) === currentYear
  })
  const currentYearTotal = currentYearOrders.reduce((s, o) => s + orderTotal(o), 0)
  const istituzionale = currentYearOrders.filter(o => o.orderType !== 'soci').reduce((s, o) => s + orderTotal(o), 0)
  const sociShop = currentYearOrders.filter(o => o.orderType === 'soci').reduce((s, o) => s + orderTotal(o), 0)
  const pctIst = currentYearTotal > 0 ? Math.round(istituzionale / currentYearTotal * 100) : 0
  const pctSoci = currentYearTotal > 0 ? Math.round(sociShop / currentYearTotal * 100) : 0

  const totalPieces = confirmed.reduce((sum, o) => sum + getAllArticles(o).reduce((s, a) => s + artPieceCount(a), 0), 0)
  const totalOmaggio = confirmed.reduce((sum, o) => sum + getAllArticles(o).reduce((s, a) => s + (a.omaggio || 0), 0), 0)

  const byClient = {}
  confirmed.forEach(o => { byClient[o.client] = (byClient[o.client] || 0) + orderTotal(o) })
  const topClients = Object.entries(byClient).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const maxClientVal = topClients[0]?.[1] || 1

  // ── Conversione preventivi ──
  const quotes = orders.filter(o => o.status === 'PREVENTIVO')
  const openCount      = quotes.filter(o => !o.lost).length
  const lostQuotes     = quotes.filter(o => o.lost)
  const lostCount      = lostQuotes.length
  const convertedCount = orders.filter(o => o.convertedFromQuote && o.status !== 'PREVENTIVO').length
  const totalQuotes    = openCount + lostCount + convertedCount
  const decidedCount   = convertedCount + lostCount
  const conversionRate = decidedCount > 0 ? Math.round(convertedCount / decidedCount * 100) : 0
  const lostRate       = decidedCount > 0 ? 100 - conversionRate : 0
  const lossReasons = {}
  lostQuotes.forEach(o => { const r = o.lostReason || 'Non specificato'; lossReasons[r] = (lossReasons[r] || 0) + 1 })
  const lossReasonRows = Object.entries(lossReasons).sort((a, b) => b[1] - a[1])
  const maxLossReason  = Math.max(...lossReasonRows.map(r => r[1]), 1)

  if (orders.length === 0) {
    return (
      <div style={{ padding: '60px 20px', textAlign: 'center' }}>
        <div style={{ fontFamily: SERIF, fontSize: 26, color: CREAM, marginBottom: 8 }}>Nessun dato ancora</div>
        <div style={{ fontSize: 15, color: MUTED }}>I grafici appariranno una volta inseriti gli ordini</div>
      </div>
    )
  }

  const kpi = (borderRight, borderTop) => ({ padding: '16px 16px 14px', minWidth: 0, borderRight: borderRight ? `1px solid ${LINE_SOFT}` : 'none', borderTop: borderTop ? `1px solid ${LINE_SOFT}` : 'none' })
  const kpiValue = { fontFamily: SERIF, fontSize: 30, lineHeight: 1.1, marginTop: 6, color: CREAM, fontVariantNumeric: NUMS, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
  const section = { marginTop: 32 }

  return (
    <div style={{ padding: '8px 16px 20px' }}>

      {/* Fascia KPI a due colonne */}
      <div style={{ ...panel, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', overflow: 'hidden' }}>
        <div style={kpi(true, false)}>
          <div style={labelCaps}>Fatturato {currentYear}</div>
          <div style={kpiValue}>{fmt(currentYearRevenue)}</div>
        </div>
        <div style={kpi(false, false)}>
          <div style={labelCaps}>Pezzi prodotti</div>
          <div style={kpiValue}>{totalPieces}</div>
        </div>
        <div style={{ ...kpi(false, true), gridColumn: '1 / -1' }}>
          <div style={labelCaps}>Pezzi in omaggio</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <div style={kpiValue}>{totalOmaggio}</div>
            {totalPieces > 0 && <div style={{ fontSize: 13, color: FAINT }}>{Math.round(totalOmaggio / totalPieces * 100)}% del totale prodotto</div>}
          </div>
        </div>
      </div>

      {/* Fatturato mensile */}
      <section style={section}>
        <SectionHead title="Fatturato mensile" style={{ marginBottom: 10 }}/>
        <MonthlyChart monthlyByYear={monthlyByYear} />
      </section>

      {/* Split istituzionale / soci */}
      <section style={section}>
        <SectionHead title={`Split ordini ${currentYear}`} style={{ marginBottom: 10 }}/>
        <div style={{ ...panel, overflow: 'hidden' }}>
          <div style={{ display: 'flex' }}>
            <div style={{ flex: 1, minWidth: 0, padding: '16px', borderRight: `1px solid ${LINE_SOFT}` }}>
              <div style={{ ...labelCaps, display: 'flex', alignItems: 'center', gap: 7 }}><span style={legendDot(BRASS)}/>Istituzionale</div>
              <div style={{ ...kpiValue, fontSize: 26 }}>{fmt(istituzionale)}</div>
              <div style={{ fontSize: 13, color: FAINT, marginTop: 2, fontVariantNumeric: NUMS }}>{pctIst}%</div>
            </div>
            <div style={{ flex: 1, minWidth: 0, padding: '16px' }}>
              <div style={{ ...labelCaps, display: 'flex', alignItems: 'center', gap: 7 }}><span style={legendDot(STEEL)}/>Soci / Shop</div>
              <div style={{ ...kpiValue, fontSize: 26 }}>{fmt(sociShop)}</div>
              <div style={{ fontSize: 13, color: FAINT, marginTop: 2, fontVariantNumeric: NUMS }}>{pctSoci}%</div>
            </div>
          </div>
          <div style={{ height: 4, display: 'flex', background: RAISED }}>
            <div style={{ width: `${pctIst}%`, background: BRASS, transition: 'width 0.6s' }} />
            <div style={{ width: `${pctSoci}%`, background: STEEL }} />
          </div>
        </div>
      </section>

      {/* Conversione preventivi */}
      {totalQuotes > 0 && (
        <section style={section}>
          <SectionHead title="Conversione preventivi" style={{ marginBottom: 10 }}/>
          <div style={{ ...panel, padding: '16px' }}>
            <div style={{ display: 'flex', marginBottom: 16 }}>
              {[['Convertiti', convertedCount, BRASS, 1], ['Persi', lostCount, STEEL, 1], ['Aperti', openCount, FAINT, 0.5]].map(([l, v, c, o]) => (
                <div key={l} style={{ flex: 1, textAlign: 'center' }}>
                  <div style={{ fontFamily: SERIF, fontSize: 28, color: CREAM, lineHeight: 1, fontVariantNumeric: NUMS }}>{v}</div>
                  <div style={{ ...labelCaps, marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={legendDot(c, o)}/>{l}</div>
                </div>
              ))}
            </div>
            {decidedCount > 0 && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ ...track(8), flex: 1, display: 'flex' }}>
                    <div style={{ width: `${conversionRate}%`, background: BRASS, transition: 'width 0.5s' }} />
                    <div style={{ width: `${lostRate}%`, background: STEEL, transition: 'width 0.5s' }} />
                  </div>
                  <span style={{ fontFamily: SERIF, fontSize: 26, color: CREAM, fontVariantNumeric: NUMS }}>{conversionRate}%</span>
                </div>
                <div style={{ fontSize: 13, color: FAINT, marginTop: 6 }}>tasso di conversione sui preventivi decisi</div>
              </>
            )}
            {lossReasonRows.length > 0 && (
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${LINE_SOFT}` }}>
                <div style={{ ...labelCaps, marginBottom: 10 }}>Motivi di perdita</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {lossReasonRows.map(([reason, count]) => (
                    <div key={reason}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 5 }}>
                        <span style={{ fontSize: 14, color: CREAM }}>{reason}</span>
                        <span style={{ fontSize: 14, fontWeight: 500, color: CREAM, fontVariantNumeric: NUMS }}>{count}</span>
                      </div>
                      <div style={track(6)}>
                        <div style={{ height: '100%', width: `${Math.round((count / maxLossReason) * 100)}%`, background: STEEL, borderRadius: 3 }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Top clienti */}
      {topClients.length > 0 && (
        <section style={section}>
          <SectionHead title="Top clienti" style={{ marginBottom: 10 }}/>
          <div style={{ ...panel, overflow: 'hidden' }}>
            {topClients.map(([name, val], i) => (
              <div key={name} style={{ padding: '14px 16px', borderTop: i ? `1px solid ${LINE_SOFT}` : 'none' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                  <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 16, color: CREAM, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                  <div style={{ fontSize: 15, fontWeight: 500, color: CREAM, fontVariantNumeric: NUMS, flexShrink: 0 }}>{fmt(val)}</div>
                </div>
                <div style={track(4)}>
                  <div style={{ height: '100%', width: `${Math.round((val / maxClientVal) * 100)}%`, background: BRASS, borderRadius: 2, transition: 'width 0.6s' }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

    </div>
  )
}
