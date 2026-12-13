// Lettura del margine da Kit Builder (api/kit-margins.js) e hook React con
// una piccola cache per sessione: la scheda cliente e il preventivo chiedono
// gli stessi codici piu' volte. Se Kit Builder non risponde, niente margine:
// le schermate restano come prima.

import { useEffect, useState } from 'react'
import { authHeader } from './supabase.js'

const cache = new Map() // codice -> { data, at }
const TTL = 60_000

export async function fetchKitMargins(codes) {
  const want = [...new Set(codes.filter(Boolean))]
  const now = Date.now()
  const missing = want.filter(c => !(cache.has(c) && now - cache.get(c).at < TTL))
  if (missing.length) {
    const res = await fetch(`/api/kit-margins?orders=${encodeURIComponent(missing.join(','))}`, { headers: await authHeader() })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || 'Kit Builder non raggiungibile')
    missing.forEach(c => cache.set(c, { data: body.orders?.[c] || null, at: now }))
  }
  return Object.fromEntries(want.map(c => [c, cache.get(c)?.data || null]).filter(([, v]) => v))
}

// { [codice]: margine } per i codici dati; {} finche' non arriva o in errore.
export function useKitMargins(codes) {
  const key = [...new Set((codes || []).filter(Boolean))].sort().join(',')
  const [margins, setMargins] = useState({})
  useEffect(() => {
    if (!key) { setMargins({}); return }
    let alive = true
    fetchKitMargins(key.split(','))
      .then(m => { if (alive) setMargins(m) })
      .catch(e => { console.warn('Margine Kit Builder:', e.message); if (alive) setMargins({}) })
    return () => { alive = false }
  }, [key])
  return margins
}
