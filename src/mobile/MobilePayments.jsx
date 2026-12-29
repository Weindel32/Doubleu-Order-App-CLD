import { eur2 as fmt } from './format.js'
import { ALERT, CLAY_TEXT, CREAM, FAINT, GREEN, GREEN_TEXT, LINE_SOFT, LINE_STRONG, MUTED, NUMS, OVERLAY, SURFACE } from '../tokens.js'
import { Field, Section, fieldLabel, ghostBtn, labelCaps, primaryBtn } from './ui.jsx'
import { paymentSummary } from '../utils/helpers.js'
import { applyPaymentToggle, formatItalian, paymentDelay, paymentDue } from '../utils/payments.js'
import usePaymentToggle from '../hooks/usePaymentToggle.js'
import { askConfirm, showAlert } from '../components/ConfirmDialog.jsx'

// Pagamenti nel dettaglio ordine: rate, incassi e totali. Segnare e togliere
// un incasso usa la stessa logica dell'elenco Ordini sul desktop.
export default function MobilePayments({ order, onOrderUpdated }) {
  const { paid, pending, residual } = paymentSummary(order)
  const { saving, asking, setAsking, toggle, confirm } = usePaymentToggle({
    order,
    onPaymentToggle: (_, ...change) => onOrderUpdated(applyPaymentToggle(order, ...change)),
    onError: () => showAlert({ title: 'Incasso non aggiornato', body: ['Controlla la connessione e riprova. Se succede ancora, aggiorna l\'app: la rata potrebbe essere cambiata.'] }),
  })
  // Sul telefono un tocco per sbaglio è facile e la data di incasso andrebbe persa.
  const press = async (p) => {
    if (p.paid && !await askConfirm({
      title: 'Togliere l\'incasso?',
      body: [`${p.type} · ${fmt(parseFloat(p.amount) || 0)}${p.paidDate ? ` · incassato il ${p.paidDate}` : ''}`, 'La rata torna da incassare. Il numero di fattura resta.'],
      confirmLabel: 'Togli incasso', tone: 'danger',
    })) return
    toggle(p)
  }

  if (!(order.payments || []).length) return null
  const close = () => { if (!saving) setAsking(null) }
  return (
    <>
      <Section title="Pagamenti">
        {order.payments.map((p, i) => {
          const due   = paymentDue(order, p)
          const delay = paymentDelay(order, p)
          const late  = !p.paid && delay !== null && delay > 0
          return (
            <div key={p.id || i} style={{ padding: '12px 0', borderBottom: `1px solid ${LINE_SOFT}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 500, color: p.paid ? GREEN : CREAM }}>
                    {p.paid ? '✓' : '○'} {p.type}
                  </div>
                  {due.date && <div style={{ fontSize: 13, color: late ? ALERT : FAINT, marginTop: 3 }}>
                    {formatItalian(due.date)}{late ? ` · scaduto da ${delay}gg` : ''}
                  </div>}
                  {p.paid && p.paidDate && <div style={{ fontSize: 13, color: GREEN_TEXT, marginTop: 2 }}>Incassato il {p.paidDate}</div>}
                  {p.method && <div style={{ fontSize: 13, color: FAINT, marginTop: 2 }}>{p.method}</div>}
                  {p.invoiceNumber && <div style={{ fontSize: 13, color: FAINT, marginTop: 2 }}>Fatt. {p.invoiceNumber}</div>}
                </div>
                <div style={{ fontSize: 15, fontWeight: 500, color: p.paid ? GREEN : CREAM, fontVariantNumeric: NUMS, whiteSpace: 'nowrap' }}>
                  {fmt(parseFloat(p.amount) || 0)}
                </div>
              </div>
              <button onClick={() => press(p)} disabled={!!saving} aria-label={`${p.paid ? 'Togli incasso' : 'Segna incassato'} ${p.type}`}
                style={{ ...ghostBtn, width: '100%', minHeight: 44, marginTop: 10, opacity: saving ? 0.5 : 1, ...(p.paid ? { color: MUTED, fontWeight: 400 } : {}) }}>
                {saving === p.id ? 'Salvataggio…' : p.paid ? 'Togli incasso' : 'Segna incassato'}
              </button>
            </div>
          )
        })}
        <div style={{ padding: '12px 0', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 14, fontVariantNumeric: NUMS }}>
          <span style={{ color: GREEN_TEXT }}>Pagato: {fmt(paid)}</span>
          {pending > 0 && <span style={{ color: MUTED }}>Atteso: {fmt(pending)}</span>}
          {residual > 0 && <span style={{ color: CLAY_TEXT }}>Residuo: {fmt(residual)}</span>}
        </div>
      </Section>

      {asking && (
        <>
          <div onClick={close} style={{ position: 'fixed', inset: 0, background: OVERLAY, zIndex: 35 }}/>
          <div role="dialog" aria-modal="true" aria-label={`Incasso ${asking.payment.type}`} style={{
            position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 36, background: SURFACE,
            borderTop: `1px solid ${LINE_STRONG}`, borderTopLeftRadius: 16, borderTopRightRadius: 16,
            padding: '20px 16px', paddingBottom: 'calc(20px + env(safe-area-inset-bottom))',
          }}>
            <div style={{ ...labelCaps, marginBottom: 16, fontVariantNumeric: NUMS }}>
              Incasso {asking.payment.type} · {fmt(parseFloat(asking.payment.amount) || 0)}
            </div>
            {/* Calendario del telefono: quello dell'app non ci sta negli schermi bassi */}
            <label style={{ display: 'block', marginBottom: 14 }}>
              <span style={fieldLabel}>Incassato il</span>
              <Field type="date" value={asking.paidISO} style={{ display: 'block', WebkitAppearance: 'none', appearance: 'none' }}
                onChange={e => setAsking(a => ({ ...a, paidISO: e.target.value }))}/>
            </label>
            <label style={{ display: 'block', marginBottom: 18 }}>
              <span style={fieldLabel}>Fattura n. (facoltativo)</span>
              <Field value={asking.invoice} placeholder="Es. FPR 23/26" autoCorrect="off" enterKeyHint="done"
                onChange={e => setAsking(a => ({ ...a, invoice: e.target.value }))}
                onKeyDown={e => { if (e.key === 'Enter') confirm() }}/>
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={close} disabled={!!saving} style={{ ...ghostBtn, flex: 1 }}>Annulla</button>
              <button onClick={confirm} disabled={!asking.paidISO || !!saving} style={{ ...primaryBtn(!asking.paidISO || !!saving), flex: 1 }}>{saving ? 'Salvataggio…' : 'Conferma'}</button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
