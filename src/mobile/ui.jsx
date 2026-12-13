import { CREAM, FAINT, LINE, LINE_SOFT, LINE_STRONG, SERIF, SANS, NUMS } from '../tokens.js'

// Pezzi comuni delle schermate telefono: titolo di sezione in Cormorant,
// liste a righe separate da LINE_SOFT (niente card per riga), pallino.

export function SectionHead({ title, count, action, style }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 6, ...style }}>
      <h2 style={{ margin: 0, fontFamily: SERIF, fontWeight: 500, fontSize: 24, color: CREAM, lineHeight: 1.15 }}>
        {title}
        {count ? <span style={{ fontFamily: SANS, fontSize: 13, color: FAINT, marginLeft: 8, fontVariantNumeric: NUMS }}>{count}</span> : null}
      </h2>
      {action}
    </div>
  )
}

// Contenitore lista: linea sopra, ogni riga chiude con LINE_SOFT.
export const listStyle = { borderTop: `1px solid ${LINE}` }

export const rowStyle = (clickable = true) => ({
  display: 'block', width: '100%', boxSizing: 'border-box', textAlign: 'left',
  padding: '14px 0', minHeight: 56, background: 'none', border: 'none',
  borderBottom: `1px solid ${LINE_SOFT}`, color: CREAM, fontFamily: SANS,
  cursor: clickable ? 'pointer' : 'default', WebkitTapHighlightColor: 'transparent',
})

export const nameStyle = { fontSize: 16, fontWeight: 500, color: CREAM, lineHeight: 1.25, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
export const metaStyle = { fontSize: 13, color: FAINT, marginTop: 3, fontVariantNumeric: NUMS, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

export function Dot({ color, size = 7 }) {
  return <span aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', background: color, flexShrink: 0, display: 'inline-block' }}/>
}

export const Chevron = () => <span aria-hidden="true" style={{ fontSize: 20, color: FAINT, lineHeight: 1, flexShrink: 0 }}>›</span>

// Bottone secondario a tutta larghezza, 46px.
export const secondaryBtn = {
  width: '100%', minHeight: 46, background: 'transparent', border: `1px solid ${LINE_STRONG}`, borderRadius: 10,
  color: CREAM, fontSize: 15, fontWeight: 500, fontFamily: SANS, cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
}

export const labelCaps = { fontSize: 12, letterSpacing: '0.1em', textTransform: 'uppercase', color: FAINT, fontWeight: 500 }

