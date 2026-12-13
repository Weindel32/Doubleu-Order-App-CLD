import { useEffect, useRef } from 'react'
import { CREAM, MUTED, FAINT, INK, SURFACE, SURFACE_2, RAISED, BRASS, ALERT, LINE, LINE_SOFT, LINE_STRONG, CHIP_BORDER, FOCUS_RING, SERIF, SANS, NUMS, chipStyle } from '../tokens.js'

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


// ── Dettagli (ordine, preventivo, cliente, prospect) ─────────────

// Barra in alto con "‹ Indietro" e, a destra, un'informazione breve.
export function TopBar({ label, onBack, right }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8, padding: '4px 16px',
      paddingTop: 'calc(4px + env(safe-area-inset-top))', borderBottom: `1px solid ${LINE}`,
      background: INK, position: 'sticky', top: 0, zIndex: 20,
    }}>
      <BackButton label={label} onClick={onBack}/>
      <div style={{ flex: 1, minWidth: 0, textAlign: 'right', fontSize: 13, color: FAINT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontVariantNumeric: NUMS }}>{right}</div>
    </div>
  )
}

export function BackButton({ label, onClick, style }) {
  return (
    <button onClick={onClick} aria-label="Indietro" style={{
      background: 'none', border: 'none', color: MUTED, cursor: 'pointer',
      padding: '0 8px 0 0', marginLeft: -4, minWidth: 44, minHeight: 48,
      display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: SANS, fontSize: 15,
      WebkitTapHighlightColor: 'transparent', ...style,
    }}><span style={{ fontSize: 28, lineHeight: 1, color: CREAM }}>‹</span>{label}</button>
  )
}

// Testata impilata come l'editor: riga sopra, nome in Cormorant, chip e meta, cifre.
export function DetailHeader({ over, title, chips, meta, figures }) {
  return (
    <header style={{ paddingTop: 18 }}>
      {over && <div style={{ ...labelCaps, fontVariantNumeric: NUMS }}>{over}</div>}
      <h1 style={{ margin: '6px 0 10px', fontFamily: SERIF, fontWeight: 500, fontSize: 32, lineHeight: 1.08, color: CREAM, overflowWrap: 'anywhere' }}>{title}</h1>
      {(chips || meta) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 14, color: MUTED }}>
          {chips}
          {meta && <span style={{ minWidth: 0 }}>{meta}</span>}
        </div>
      )}
      {figures && figures.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 28px', marginTop: 16 }}>
          {figures.map(f => (
            <div key={f.label} style={{ minWidth: 0 }}>
              <div style={labelCaps}>{f.label}</div>
              <div style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1, fontVariantNumeric: NUMS, whiteSpace: 'nowrap', color: f.color || CREAM }}>{f.value}</div>
            </div>
          ))}
        </div>
      )}
    </header>
  )
}

// Sezione: titolo in Cormorant, corpo in un pannello SURFACE.
export function Section({ title, action, children, flush, style }) {
  return (
    <section style={{ marginTop: 28, ...style }}>
      {title && <SectionHead title={title} action={action} style={{ marginBottom: 10 }}/>}
      <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: flush ? 0 : '0 16px', overflow: 'hidden' }}>
        {/* -1: l'ultima riga non raddoppia il bordo del pannello */}
        <div style={{ marginBottom: flush ? 0 : -1 }}>{children}</div>
      </div>
    </section>
  )
}

export function InfoRow({ label, value, valueColor, href }) {
  if (value === null || value === undefined || value === '') return null
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
      minHeight: 48, padding: '10px 0', boxSizing: 'border-box', borderBottom: `1px solid ${LINE_SOFT}`,
    }}>
      <span style={{ fontSize: 14, color: MUTED, flexShrink: 0 }}>{label}</span>
      {href ? (
        <a href={href} style={{ fontSize: 16, color: valueColor || BRASS, textDecoration: 'none', textAlign: 'right', padding: '12px 0', margin: '-12px 0', minWidth: 0, overflowWrap: 'anywhere' }}>{value}</a>
      ) : (
        <span style={{ fontSize: 16, color: valueColor || CREAM, textAlign: 'right', maxWidth: '65%', fontVariantNumeric: NUMS }}>{value}</span>
      )}
    </div>
  )
}

// Testo libero dentro una sezione (note).
export const sectionText = { padding: '12px 0', fontSize: 15, color: CREAM, lineHeight: 1.65, borderBottom: `1px solid ${LINE_SOFT}` }

// ── Chip ─────────────────────────────────────────────────────────
export const dotChip = (dot) => ({ ...chipStyle(dot), height: 24, fontSize: 12 })
export const neutralChip = {
  display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 10px', borderRadius: 12,
  fontSize: 12, fontWeight: 500, color: CREAM, border: `1px solid ${CHIP_BORDER}`,
  whiteSpace: 'nowrap', fontFamily: SANS, lineHeight: 1, flexShrink: 0,
}

// ── Campi e bottoni ──────────────────────────────────────────────
export const fieldLabel = { fontSize: 13, fontWeight: 500, color: MUTED, marginBottom: 6, display: 'block' }
export const fieldStyle = (focused) => ({
  width: '100%', boxSizing: 'border-box', minHeight: 48,
  background: SURFACE_2, border: `1px solid ${focused ? BRASS : LINE}`, borderRadius: 10,
  boxShadow: focused ? `0 0 0 3px ${FOCUS_RING}` : 'none',
  padding: '12px 14px', color: CREAM, fontSize: 16, outline: 'none', fontFamily: SANS, colorScheme: 'dark',
  transition: 'border-color 0.15s, box-shadow 0.15s',
})
// Campo che mostra il focus da solo (senza stato React).
export function Field({ as: Tag = 'input', style, onFocus, onBlur, ...props }) {
  return (
    <Tag {...props} style={{ ...fieldStyle(false), ...style }}
      onFocus={e => { e.currentTarget.style.borderColor = BRASS; e.currentTarget.style.boxShadow = `0 0 0 3px ${FOCUS_RING}`; onFocus?.(e) }}
      onBlur={e => { e.currentTarget.style.borderColor = LINE; e.currentTarget.style.boxShadow = 'none'; onBlur?.(e) }}/>
  )
}

export const primaryBtn = (disabled) => ({
  minHeight: 48, padding: '0 18px', borderRadius: 10, border: 'none',
  background: disabled ? RAISED : BRASS, color: disabled ? FAINT : INK,
  fontSize: 15, fontWeight: 600, fontFamily: SANS, cursor: disabled ? 'default' : 'pointer',
  WebkitTapHighlightColor: 'transparent',
})
export const ghostBtn = {
  minHeight: 48, padding: '0 16px', borderRadius: 10, background: 'transparent',
  border: `1px solid ${LINE_STRONG}`, color: CREAM, fontSize: 15, fontWeight: 500, fontFamily: SANS,
  cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
}
export const dangerBtn = { ...ghostBtn, color: ALERT }

// ── Segmento (filtri) ────────────────────────────────────────────
// Scorre in orizzontale se le voci non ci stanno; la voce attiva resta in vista.
export function Segment({ items, value, onChange, label, fill, wrap }) {
  const ref = useRef(null)
  useEffect(() => {
    const box = ref.current, el = box?.querySelector('[aria-pressed="true"]')
    if (el) box.scrollLeft = Math.max(0, el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2)
  }, [value])
  return (
    <div ref={ref} role="group" aria-label={label} style={{
      position: 'relative', display: 'flex', flexWrap: wrap ? 'wrap' : 'nowrap', gap: 4, padding: 4, overflowX: wrap ? 'visible' : 'auto', background: SURFACE,
      border: `1px solid ${LINE}`, borderRadius: 10, scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch',
    }}>
      {items.map(it => {
        const active = it.active !== undefined ? it.active : value === it.key
        return (
          <button key={it.key} aria-pressed={active} onClick={() => onChange(it.key)} style={{
            flex: wrap ? '1 0 auto' : fill ? 1 : '0 0 auto', minHeight: 44, padding: '0 14px', borderRadius: 7, border: 'none',
            background: active ? RAISED : 'transparent', color: active ? CREAM : MUTED,
            fontSize: 14, fontWeight: 500, cursor: 'pointer', fontFamily: SANS, whiteSpace: 'nowrap',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            WebkitTapHighlightColor: 'transparent',
          }}>
            {it.dot && <Dot color={it.dot} size={6}/>}
            {it.label}
            {it.count !== undefined && it.count !== null && <span style={{ color: FAINT, fontVariantNumeric: NUMS }}>{it.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

// Campo di ricerca 48px con × per cancellare.
export function SearchField({ value, onChange, placeholder, label }) {
  return (
    <div style={{ position: 'relative' }}>
      <Field type="text" inputMode="search" value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} aria-label={label} autoCapitalize="none" autoCorrect="off" enterKeyHint="search"
        style={{ paddingRight: 46, WebkitAppearance: 'none', appearance: 'none' }}/>
      {value && (
        <button onClick={() => onChange('')} aria-label="Cancella ricerca" style={{
          position: 'absolute', right: 0, top: 0, width: 46, height: 48, background: 'none', border: 'none',
          color: MUTED, fontSize: 22, cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
        }}>×</button>
      )}
    </div>
  )
}

// Riga "N elementi" sopra una lista, con azione a destra.
export function ListMeta({ children, action }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '16px 0 8px', minHeight: 44 }}>
      <div style={{ fontSize: 13, color: FAINT, fontVariantNumeric: NUMS, minWidth: 0 }}>{children}</div>
      {action}
    </div>
  )
}

export const emptyText = { textAlign: 'center', padding: '40px 0', fontSize: 15, color: MUTED }
