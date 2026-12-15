import { useState, useRef, useEffect } from 'react'
import { allProducts } from '../data/productCatalog.js'
import { GOLD, CREAM, MUTED, BORDER, RAISED, LINE_STRONG } from '../tokens.js'
import { s } from '../tokens.js'

export default function SpAutocomplete({ value, category, onSelect, inputStyle }) {
  const [query, setQuery] = useState(value || '')
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    setQuery(value || '')
  }, [value])

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const filtered = (() => {
    const catalog = allProducts()
    const byCat = category && category !== 'Altro'
      ? catalog.filter(p => p.category === category)
      : catalog
    if (query.trim().length === 0) return byCat.slice(0, 12)
    return byCat.filter(p =>
      p.code.toLowerCase().includes(query.toLowerCase()) ||
      p.description.toLowerCase().includes(query.toLowerCase())
    ).slice(0, 12)
  })()

  function handleChange(e) {
    setQuery(e.target.value)
    setOpen(true)
  }

  function handleSelect(product) {
    setQuery(product.code)
    setOpen(false)
    onSelect(product)
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <label style={s.label}>Codice DUSP *</label>
      <input
        style={inputStyle}
        value={query}
        onChange={handleChange}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder="DUSP 206 o felpa..."
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <div style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          zIndex: 2000,
          marginTop: 4,
          background: RAISED,
          border: `1px solid ${BORDER}`,
          borderRadius: 8,
          boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          minWidth: '100%',
          maxWidth: 440,
          maxHeight: 280,
          overflowY: 'auto',
        }}>
          {filtered.map((product, i) => (
            <div
              key={product.code + i}
              onMouseDown={() => handleSelect(product)}
              style={{
                padding: '9px 14px',
                cursor: 'pointer',
                borderBottom: `1px solid ${LINE_STRONG}`,
                display: 'flex',
                alignItems: 'baseline',
                gap: 12,
              }}
              onMouseEnter={e => e.currentTarget.style.background = RAISED}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              <span style={{ fontSize: 11, fontWeight: 700, color: MUTED, letterSpacing: 1, whiteSpace: 'nowrap' }}>
                {product.code}
              </span>
              <span style={{ fontSize: 12, color: CREAM, letterSpacing: 0.3 }}>
                {product.description}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
