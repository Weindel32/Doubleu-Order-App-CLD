// ─── Registro degli avvisi di spedizione inviati per email ───────
// Tabella ship_notices (supabase/ship_notices.sql): una riga per ogni email
// partita davvero (la scrive api/ship-notice-email.js dopo la conferma di
// Resend). Qui un elenco condiviso tra i componenti: si carica una volta e
// si aggiorna dopo ogni invio, così pulsanti e pagina Spedizioni sanno
// quali spedizioni sono già state comunicate al cliente.

import { useEffect, useState } from 'react'
import { supabase } from './supabase.js'

let notices = null          // null = non ancora caricato
let loading = null
const listeners = new Set()
const emit = () => listeners.forEach(fn => fn(notices))

// Chiave di una spedizione: ordine + spedizione, oppure invio campioni
export const noticeKey = (send) => !send ? '' : send.kind === 'ordine'
  ? `o:${send.orderId}:${send.deliveryId}`
  : `c:${send.sampleId}`
const rowKey = (r) => r.kind === 'ordine' ? `o:${r.order_id}:${r.delivery_id}` : `c:${r.sample_id}`

export function loadShipNotices() {
  if (loading) return loading
  loading = supabase.from('ship_notices').select('*').order('sent_at', { ascending: false })
    .then(({ data, error }) => {
      if (error) { console.error('ship_notices:', error); notices = notices || []; return notices }
      notices = data || []; emit(); return notices
    })
    .finally(() => { loading = null })
  return loading
}

// Dopo un invio: la riga restituita dal server entra subito nell'elenco
export function addShipNotice(row) {
  if (!row) return
  notices = [row, ...(notices || [])]; emit()
}

// Per l'anteprima e i test: elenco già pronto, senza database
export function seedShipNotices(list) { notices = list; emit() }

// Ultimo invio per una spedizione (il più recente), o null
export function lastNotice(list, send) {
  const k = noticeKey(send)
  return (list || []).find(r => rowKey(r) === k) || null
}

export function useShipNotices() {
  const [list, setList] = useState(notices)
  useEffect(() => {
    listeners.add(setList)
    if (notices === null) loadShipNotices()
    else setList(notices)
    return () => { listeners.delete(setList) }
  }, [])
  return list || []
}
