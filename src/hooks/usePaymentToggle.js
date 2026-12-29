import { useState } from 'react'
import { quickTogglePayment } from '../lib/dataService.js'
import { toItalianDate } from '../components/DatePicker.jsx'
import { todayISO } from '../utils/samples.js'

// Segnare e togliere un incasso: una logica sola per l'elenco Ordini del
// desktop e per il dettaglio ordine sul telefono. Segnare un incasso chiede
// data reale e fattura emessa per quel pagamento (è il momento in cui la
// fattura esiste davvero, dopo ce se ne dimentica).
//
//   asking   { payment, paidISO, invoice } mentre si chiedono i dati, o null
//   saving   id della rata in salvataggio, o null
//   onError  facoltativo: se il salvataggio fallisce viene chiamato e i dati
//            inseriti restano aperti per riprovare
export default function usePaymentToggle({ order, onPaymentToggle, onError }) {
  const [saving, setSaving] = useState(null)
  const [asking, setAsking] = useState(null)
  const save = async (payment, nowPaid, paidDate, invoice) => {
    setSaving(payment.id)
    const ok = await quickTogglePayment(payment.id, nowPaid, paidDate, invoice)
    if (ok) onPaymentToggle(order.id, payment.id, nowPaid, paidDate, invoice)
    setSaving(null)
    if (ok || !onError) setAsking(null)
    if (!ok) onError?.()
  }
  const toggle = (payment) => {
    if (payment.paid) return save(payment, false, null, '')
    setAsking({ payment, paidISO: todayISO(), invoice: payment.invoiceNumber || '' })
  }
  const confirm = () => {
    if (asking?.paidISO && !saving) return save(asking.payment, true, toItalianDate(asking.paidISO), asking.invoice)
  }
  return { saving, asking, setAsking, toggle, confirm }
}
