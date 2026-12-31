import { authHeader } from './supabase.js'

// Margini degli ordini dal consuntivo del Production Sheet (api/order-margins.js).
export async function fetchOrderMargins(codes) {
  if (!codes.length) return []
  const res = await fetch(`/api/order-margins?orders=${encodeURIComponent(codes.join(','))}`, { headers: await authHeader() })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !Array.isArray(body.orders)) throw new Error(body.error || 'Production Sheet non raggiungibile')
  return body.orders
}
