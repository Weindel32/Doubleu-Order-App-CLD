import { MUTED, FAINT, BRASS, LINE_SOFT, ROW_HOVER } from '../tokens.js'
import { s } from '../tokens.js'

// `bare`: cella di una fascia KPI (Dashboard) — niente bordo ne' sfondo
// propri, divisore a destra con `divider`, tutta la cella cliccabile.
export default function StatCard({ label, value, sub, accent, onClick, bare, divider, title }) {
  if (bare) {
    return (
      <div
        role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} title={title}
        onClick={onClick}
        onKeyDown={e => { if (onClick && e.key === 'Enter') onClick() }}
        style={{ padding: '26px 28px', minWidth: 0, borderRight: divider ? `1px solid ${LINE_SOFT}` : 'none', cursor: onClick ? 'pointer' : 'default', transition: 'background 0.15s' }}
        onMouseEnter={e => { if (onClick) e.currentTarget.style.background = ROW_HOVER }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
      >
        <div style={{ ...s.statLabel, letterSpacing: '0.1em' }}>{label}</div>
        <div style={s.statValue}>{value}</div>
        {sub && <div style={{ ...s.statSub, color: FAINT }}>{sub}</div>}
      </div>
    )
  }
  return (
    <div
      style={{ ...s.statCard(accent), ...(onClick ? { cursor: 'pointer', transition: 'opacity 0.15s' } : {}) }}
      onClick={onClick}
      onMouseEnter={e => { if (onClick) e.currentTarget.style.opacity = '0.8' }}
      onMouseLeave={e => { if (onClick) e.currentTarget.style.opacity = '1' }}
    >
      <div style={{ ...s.statLabel, color: MUTED }}>{label}</div>
      <div style={s.statValue}>{value}</div>
      {sub && <div style={{ ...s.statSub, color: MUTED }}>{sub}</div>}
      {onClick && <div style={{ fontSize: 13, color: BRASS, marginTop: 10 }}>Vedi ordini →</div>}
    </div>
  )
}
