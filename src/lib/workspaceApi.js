// Lettura di "Attivo sul cliente" da api/client-workspace.js, che tiene
// la chiave del database delle altre app lato server.

import { authHeader } from './supabase.js'

// Id da cercare nelle altre app: il cliente e i prospect da cui e' nato
// (Kit Builder e analisi possono essere stati fatti quando era prospect);
// codici dei suoi ordini (schede collegate all'ordine ma non al cliente).
export async function fetchClientWorkspace({ clientId, prospectIds = [], orderIds = [] }) {
  const qs = new URLSearchParams({ client: clientId })
  if (prospectIds.length) qs.set('prospects', prospectIds.join(','))
  if (orderIds.length) qs.set('orders', orderIds.join(','))
  const res = await fetch(`/api/client-workspace?${qs}`, { headers: await authHeader() })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Lettura delle altre app non riuscita')
  return data
}
