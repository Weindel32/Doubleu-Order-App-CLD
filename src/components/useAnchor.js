import { useRef, useState, useLayoutEffect } from 'react'

// Posizione fissa di un pannello sotto (o sopra) l'elemento che lo apre.
// Serve nelle tabelle dentro un box con overflow, che taglierebbe un
// pannello in posizione assoluta. Segue scorrimento e ridimensionamento.
export default function useAnchor(open, { height = 320, align = 'left' } = {}) {
  const ref = useRef(null)
  const [pos, setPos] = useState(null)
  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    const update = () => {
      if (!ref.current) return
      const r = ref.current.getBoundingClientRect()
      const up = window.innerHeight - r.bottom < height && r.top > height
      const x = align === 'right' ? { right: window.innerWidth - r.right } : { left: r.left }
      setPos({ position: 'fixed', ...x, ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) })
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => { window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update) }
  }, [open, height, align])
  return [ref, pos]
}
