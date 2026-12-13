import { useState, useEffect, useRef, useCallback } from 'react'
import { buildSizesPdf, shareOrDownload, sizesPdfName } from '../lib/sizesPdf.js'
import { getPublicForm, savePublicForm, reopenPublicForm, requestPublicChange, linePieces, formPieces, lineSizes, GRID_LABEL, orderedGrids } from '../lib/orderForms.js'

// Pagina pubblica del modulo taglie (/taglie/<token>): la vede il cliente, dal
// telefono, senza login. Mostra solo gli articoli dell'ordine e le
// taglie: nessun prezzo, nessun dato interno. Fondo chiaro e non il navy
// dell'app: si compila spesso in piedi, al circolo, anche in pieno sole.

// Variante chiara di DESIGN §2: è l'unica pagina dell'app su fondo chiaro,
// per questo i colori stanno qui e non in tokens.js.
const C = {
  bg: '#F6F2EA', card: '#FFFFFF', ink: '#111D38', muted: '#5F6A80',
  line: '#E4DCCD', track: '#EEE6DA', field: '#FBF9F5',
  gold: '#7A5F30', filledLine: '#C9B28A', filledBg: '#FBF6EC',
  green: '#2F7A51', greenSoft: 'rgba(47,122,81,0.08)', greenLine: 'rgba(47,122,81,0.3)',
  clay: '#B4532C', claySoft: 'rgba(180,83,44,0.07)', clayLine: 'rgba(180,83,44,0.3)',
  disabled: '#C9C2B5',
}
const serif = "'Cormorant Garamond', serif"
const sans  = "'Inter', sans-serif"
const NUM   = 'tabular-nums lining-nums'
// Etichetta di sezione: piccola, spaziata, in maiuscolo (come nell'app).
const smallCaps = { fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: C.muted }

const fmtDateTime = (iso) => iso ? new Date(iso).toLocaleString('it-IT', {
  timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
}) : ''
const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: 'long' }) : ''

function sizesSummary(line, s) {
  const parts = []
  for (const g of orderedGrids(line.grids)) {
    if (g === 'uni') { if ((s?.uni || 0) > 0) parts.push('taglia unica'); continue }
    for (const sz of lineSizes(line, g)) {
      const v = s?.[g]?.[sz] || 0
      if (v > 0) parts.push(`${g === 'kids' ? sz + ' anni' : sz}: ${v}`)
    }
  }
  return parts.join(' · ')
}

function PreviewBanner({ onClose }) {
  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 5, padding: '10px 16px', background: C.ink, color: C.bg,
      display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, lineHeight: 1.45, fontFamily: sans }}>
      <div style={{ flex: 1 }}>
        <b style={{ letterSpacing: '0.12em', fontWeight: 600 }}>ANTEPRIMA</b> · così il cliente vedrà il modulo. I campi sono bloccati: qui non si salva nulla.
      </div>
      <button onClick={onClose} style={{ background: 'transparent', border: `1px solid ${C.muted}`, color: C.bg, borderRadius: 10,
        height: 36, padding: '0 14px', fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: sans, flexShrink: 0 }}>Chiudi</button>
    </div>
  )
}

function Shell({ children, clientName }) {
  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.ink, fontFamily: sans }}>
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '28px 20px 140px', boxSizing: 'border-box' }}>
        <header style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontFamily: serif, fontSize: 26, fontWeight: 500, letterSpacing: '0.3em', paddingLeft: '0.3em', color: C.ink }}>DOUBLEU</div>
          <div style={{ fontSize: 11, letterSpacing: '0.16em', color: C.gold, textTransform: 'uppercase', marginTop: 4 }}>Modulo taglie</div>
          {clientName && <h1 style={{ fontFamily: serif, fontSize: 30, fontWeight: 500, lineHeight: 1.1, margin: '18px 0 0', color: C.ink, overflowWrap: 'anywhere' }}>{clientName}</h1>}
        </header>
        {children}
      </div>
    </div>
  )
}

function Message({ title, text, clientName }) {
  return (
    <Shell clientName={clientName}>
      <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: '28px 22px', textAlign: 'center' }}>
        <div style={{ fontFamily: serif, fontSize: 26, fontWeight: 500, marginBottom: 10 }}>{title}</div>
        <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.6 }}>{text}</div>
      </div>
    </Shell>
  )
}

function SizeCell({ label, value, onChange, disabled }) {
  const on = value > 0
  return (
    <label style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, minWidth: 0 }}>
      <span style={{ fontSize: 12, fontWeight: on ? 600 : 500, color: on ? C.ink : C.muted, fontVariantNumeric: NUM }}>{label}</span>
      <input
        type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" disabled={disabled}
        value={value > 0 ? String(value) : ''} placeholder="0"
        onFocus={e => e.target.select()}
        onChange={e => onChange(Math.min(9999, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))}
        aria-label={label === 'Quantità' ? label : `Taglia ${label}`}
        style={{
          width: '100%', boxSizing: 'border-box', height: 46, textAlign: 'center', fontSize: 16, fontWeight: on ? 600 : 500, fontFamily: sans,
          fontVariantNumeric: NUM, color: C.ink, background: on ? C.filledBg : C.card,
          border: `1px solid ${on ? C.filledLine : C.line}`, borderRadius: 10,
          WebkitAppearance: 'none', padding: 0, minWidth: 0,
        }}
      />
    </label>
  )
}

function LineCard({ line, sizes, setLineSizes, readOnly }) {
  const s = sizes[line.key] || {}
  const n = linePieces(line, sizes)
  const exp = line.expected
  const matches = exp && n === exp
  const set = (grid, sz, v) => setLineSizes(line.key, grid === 'uni'
    ? { ...s, uni: v }
    : { ...s, [grid]: { ...(s[grid] || {}), [sz]: v } })

  // Stato "N di M": verde quando torna, terracotta se si va oltre il
  // previsto (lo stesso caso che il riepilogo segnala), ottone altrimenti.
  const over = exp && n > exp
  const tone = matches ? C.green : over ? C.clay : C.gold
  return (
    <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: '18px 16px', marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>{line.description || line.category || 'Articolo'}</div>
          {line.color && <div style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>{line.color}</div>}
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', fontVariantNumeric: NUM, color: exp ? tone : C.muted }}>
          {exp ? <>{n} di {exp} previsti{matches ? ' ✓' : ''}</> : <>{n} pezzi</>}
        </div>
      </div>
      {exp ? (
        <div style={{ height: 3, borderRadius: 2, background: C.track, margin: '14px 0 16px', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.min(100, Math.round(n / exp * 100))}%`, background: tone, transition: 'width 0.3s' }}/>
        </div>
      ) : <div style={{ height: 14 }}/>}

      {orderedGrids(line.grids).map(grid => (
        <div key={grid} style={{ marginTop: 10 }}>
          {line.grids.length > 1 && grid !== 'uni' && (
            <div style={{ ...smallCaps, marginBottom: 8 }}>
              {GRID_LABEL[grid]}{grid === 'kids' ? ' · anni' : ''}
            </div>
          )}
          {grid === 'uni' ? (
            // Articolo senza taglia: si chiede solo quanti pezzi servono.
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12 }}>
              <div style={{ width: 120 }}>
                <SizeCell label="Quantità" value={s.uni || 0} onChange={v => set('uni', null, v)} disabled={readOnly}/>
              </div>
              <div style={{ fontSize: 13, color: C.muted, paddingBottom: 14 }}>taglia unica</div>
            </div>
          ) : (
            // Solo le taglie disponibili: quelle escluse non si mostrano.
            // Colonne fisse (6 adulto, 7 bambino) per tenere la stessa
            // larghezza di casella tra le righe.
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${grid === 'adult' ? 6 : 7}, minmax(0, 1fr))`, gap: 6 }}>
              {lineSizes(line, grid).map(sz => (
                <SizeCell key={sz} label={sz} value={s[grid]?.[sz] || 0} onChange={v => set(grid, sz, v)} disabled={readOnly}/>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  )
}

function KitHeader({ name }) {
  return <div style={{ ...smallCaps, color: C.gold, margin: '22px 2px 10px' }}>{name}</div>
}

function Summary({ lines, sizes }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: '6px 16px' }}>
      {lines.map((l, i) => {
        const n = linePieces(l, sizes)
        const off = l.expected && n !== l.expected
        return (
          <div key={l.key} style={{ padding: '12px 0', borderTop: i ? `1px solid ${C.line}` : 'none' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ fontSize: 14, fontWeight: 500, minWidth: 0 }}>{l.description || l.category} <span style={{ color: C.muted, fontWeight: 400 }}>{l.color}</span></div>
              <div style={{ fontSize: 14, fontWeight: 600, color: n === 0 || off ? C.clay : C.ink, whiteSpace: 'nowrap', fontVariantNumeric: NUM }}>{n} pz</div>
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4, lineHeight: 1.5, fontVariantNumeric: NUM }}>
              {n === 0 ? 'Nessuna taglia inserita' : sizesSummary(l, sizes[l.key])}
              {off ? <span style={{ color: C.clay }}>{` · previsti ${l.expected}`}</span> : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// Bottoni alti 48: principale navy (#111D38) su fondo chiaro, secondario bianco.
const btn = (primary, disabled) => ({
  height: 48, padding: '0 22px', borderRadius: 12, fontSize: 15, fontWeight: 600, fontFamily: sans,
  cursor: disabled ? 'default' : 'pointer', width: '100%', boxSizing: 'border-box',
  border: primary ? 'none' : `1px solid ${C.line}`,
  background: primary ? (disabled ? C.disabled : C.ink) : C.card,
  color: primary ? C.bg : (disabled ? C.muted : C.ink),
})

const inputStyle = {
  width: '100%', boxSizing: 'border-box', minHeight: 46, padding: '12px 14px', fontSize: 16, fontFamily: sans, color: C.ink,
  background: C.field, border: `1px solid ${C.line}`, borderRadius: 10,
}
const fieldLabel = { display: 'block', fontSize: 13, fontWeight: 500, color: C.ink, marginBottom: 8 }

// Richiesta a testo libero: per l'ordine gia' in produzione, o per cio' che
// il modulo non copre (un articolo in piu', un colore diverso). Non cambia
// niente da sola: arriva a DOUBLEU, che risponde.
function ChangeRequest({ token, form, setForm, locked }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr]   = useState('')
  const send = async () => {
    if (!text.trim()) return
    setBusy(true); setErr('')
    const r = await requestPublicChange(token, text)
    setBusy(false)
    if (r.error) { setErr('Invio non riuscito. Riprova tra qualche istante.'); return }
    setForm(r.form); setText('')
  }
  return (
    <div style={{ marginTop: 30, borderTop: `1px solid ${C.line}`, paddingTop: 24 }}>
      <div style={{ fontFamily: serif, fontSize: 24, fontWeight: 500, marginBottom: 6 }}>{locked ? 'Serve una modifica?' : 'Altre richieste'}</div>
      <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6, marginBottom: 12 }}>
        {locked
          ? 'Scrivici cosa va cambiato: verifichiamo se è ancora possibile e ti rispondiamo.'
          : 'Per aggiungere articoli o cambiare qualcosa che qui non trovi, scrivici: ti rispondiamo noi.'}
      </div>
      {form.change_request && (
        <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 14px', fontSize: 13, color: C.muted, marginBottom: 12, lineHeight: 1.5 }}>
          <div style={{ ...smallCaps, color: C.gold, marginBottom: 4 }}>
            Richiesta inviata{form.change_requested_at ? ` il ${fmtDateTime(form.change_requested_at)}` : ''}
          </div>
          <div style={{ whiteSpace: 'pre-wrap', color: C.ink }}>{form.change_request}</div>
        </div>
      )}
      <textarea style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }} value={text} onChange={e => setText(e.target.value)}
        placeholder={locked ? 'Es. 2 felpe M in più, una L diventa XL' : 'Es. aggiungere 10 cappellini'} maxLength={2000}/>
      {err && <div style={{ color: C.clay, fontSize: 13, marginTop: 10 }}>{err}</div>}
      <div style={{ marginTop: 10 }}>
        <button style={btn(false, busy || !text.trim())} disabled={busy || !text.trim()} onClick={send}>{busy ? 'Invio…' : 'Invia la richiesta'}</button>
      </div>
    </div>
  )
}

// preview: modulo da mostrare dentro l'app prima dell'invio (vedi
// OrderFormModal). Stessa pagina del cliente, ma a campi bloccati: niente
// salvataggio, niente invio, nessuna chiamata al server.
export default function ClientOrderForm({ token, preview, onClosePreview }) {
  const [state, setState]     = useState(preview ? 'ready' : 'loading')   // loading | ready | missing | error
  const [form, setForm]       = useState(preview || null)
  const [sizes, setSizes]     = useState(preview?.sizes || {})
  const [contact, setContact] = useState('')
  const [note, setNote]       = useState('')
  const [step, setStep]       = useState('edit')      // edit | review | done
  const [save, setSave]       = useState('idle')      // idle | pending | saving | saved | error
  const [submitErr, setSubmitErr] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [reopening, setReopening] = useState(false)
  const [reopenErr, setReopenErr] = useState('')
  const dirty = useRef(false)
  const latest = useRef({})
  latest.current = { sizes, contact, note }

  useEffect(() => {
    if (preview) return
    document.title = 'DOUBLEU · Modulo taglie'
    // Il body dell'app e' navy: si vedrebbe nel rimbalzo dello scroll.
    document.body.style.background = C.bg
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', C.bg)
    getPublicForm(token).then(({ form, error }) => {
      if (error) { setState('error'); return }
      if (!form) { setState('missing'); return }
      setForm(form); setSizes(form.sizes || {}); setContact(form.contact_name || ''); setNote(form.client_note || '')
      if (form.status !== 'aperto' || form.locked) setStep('done')
      setState('ready')
    })
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  const flush = useCallback(async () => {
    if (preview || !dirty.current) return
    dirty.current = false
    setSave('saving')
    const r = await savePublicForm(token, { ...latest.current })
    if (r.error) { setSave('error'); dirty.current = true } else setSave('saved')
  }, [token, preview])

  // Salvataggio automatico: il cliente puo' chiudere e riprendere dallo
  // stesso link, anche giorni dopo, mentre raccoglie le taglie.
  useEffect(() => {
    if (save !== 'pending') return
    const t = setTimeout(flush, 1200)
    return () => clearTimeout(t)
  }, [save, sizes, contact, note, flush])

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [flush])

  // PDF del riepilogo preparato appena si arriva alla pagina finale: al tocco
  // del pulsante deve essere gia' pronto (vedi shareOrDownload).
  const [pdf, setPdf] = useState({})
  useEffect(() => {
    if (step !== 'done' || !form) return
    let live = true
    setPdf({})
    buildSizesPdf({ form, lines: form.lines || [], sizes: form.sizes || {} })
      .then(blob => { if (live) setPdf({ blob }) })
      .catch(() => { if (live) setPdf({ error: true }) })
    return () => { live = false }
  }, [step, form])

  const touch = () => { dirty.current = true; setSave('pending') }
  const setLineSizes = (key, v) => { setSizes(prev => ({ ...prev, [key]: v })); touch() }

  if (state === 'loading') return <Message title="Caricamento…" text=""/>
  if (state === 'missing') return <Message title="Modulo non disponibile" text="Il link non è valido o è stato disattivato. Contatta DOUBLEU per riceverne uno nuovo."/>
  if (state === 'error')   return <Message title="Qualcosa non ha funzionato" text="Non riusciamo a caricare il modulo. Controlla la connessione e ricarica la pagina."/>

  const lines = form.lines || []
  const total = formPieces(lines, sizes)
  const readOnly = step === 'done' || form.expired || !!preview

  if (form.expired && form.status === 'aperto') {
    return <Message clientName={form.client_name} title="Modulo scaduto" text="Il tempo per compilare questo modulo è terminato. Contatta DOUBLEU per riaprirlo."/>
  }

  const submit = async () => {
    if (!contact.trim()) { setSubmitErr('Inserisci il nome di chi compila il modulo.'); return }
    setSubmitting(true); setSubmitErr('')
    dirty.current = false
    const r = await savePublicForm(token, { sizes, contact, note, submit: true })
    setSubmitting(false)
    if (r.error) {
      setSubmitErr(/gia inviato/.test(r.error) ? 'Il modulo risulta già inviato.' : /scaduto/.test(r.error) ? 'Il modulo è scaduto.'
        : /bloccato/.test(r.error) ? 'L\'ordine è entrato in produzione: le taglie non sono più modificabili. Contatta DOUBLEU.'
        : 'Invio non riuscito. Riprova tra qualche istante.')
      return
    }
    setForm(r.form); setStep('done'); window.scrollTo(0, 0)
  }

  if (step === 'done') {
    const reopen = async () => {
      setReopening(true); setReopenErr('')
      const r = await reopenPublicForm(token)
      setReopening(false)
      if (r.error) {
        setReopenErr(/bloccato/.test(r.error) ? 'L\'ordine è entrato in produzione: non è più possibile modificare le taglie.' : /scaduto/.test(r.error) ? 'Il modulo è scaduto.' : 'Non riusciamo a riaprire il modulo. Riprova.')
        if (r.form) setForm(r.form)
        return
      }
      setForm(r.form); setSizes(r.form.sizes || {}); setStep('edit'); window.scrollTo(0, 0)
    }
    const canEdit = !form.locked && !form.expired
    return (
      <Shell clientName={form.client_name}>
        {form.locked ? (
          <div style={{ background: C.filledBg, border: `1px solid ${C.filledLine}`, borderRadius: 16, padding: '18px 18px', marginBottom: 20 }}>
            <div style={{ fontFamily: serif, fontSize: 24, fontWeight: 500, color: C.ink }}>Ordine in produzione</div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 1.6 }}>
              Le taglie qui sotto sono quelle in lavorazione e non si possono più modificare da qui.
              Se serve un cambiamento, scrivici con il modulo in fondo alla pagina.
            </div>
          </div>
        ) : (
          <div style={{ background: C.greenSoft, border: `1px solid ${C.greenLine}`, borderRadius: 16, padding: '18px 18px', marginBottom: 20 }}>
            <div style={{ fontFamily: serif, fontSize: 24, fontWeight: 500, color: C.green }}>Taglie inviate</div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 1.6 }}>
              {form.submitted_at ? `Ricevute il ${fmtDateTime(form.submitted_at)}` : 'Ricevute'}{form.contact_name ? ` da ${form.contact_name}` : ''}.
              {' '}{canEdit ? 'Finché l\'ordine non entra in produzione puoi ancora correggerle da questo link.' : 'Le verifichiamo e ti confermiamo l\'ordine.'}
            </div>
          </div>
        )}
        {canEdit && (
          <div style={{ marginBottom: 20 }}>
            <button style={btn(true, reopening)} disabled={reopening} onClick={reopen}>{reopening ? 'Apertura…' : 'Modifica le taglie'}</button>
            {reopenErr && <div style={{ color: C.clay, fontSize: 13, marginTop: 10 }}>{reopenErr}</div>}
          </div>
        )}
        <Summary lines={lines} sizes={sizes}/>
        <div style={{ textAlign: 'center', fontSize: 14, color: C.muted, marginTop: 16, fontVariantNumeric: NUM }}>Totale <b style={{ color: C.ink }}>{total}</b> pezzi</div>
        {form.client_note && <div style={{ fontSize: 13, color: C.muted, marginTop: 14, whiteSpace: 'pre-wrap' }}>Note: {form.client_note}</div>}
        <div style={{ marginTop: 18 }}>
          <button style={btn(false, !pdf.blob)} disabled={!pdf.blob} onClick={() => shareOrDownload(pdf.blob, sizesPdfName(form))}>
            {pdf.blob ? 'Scarica il riepilogo PDF' : pdf.error ? 'PDF non disponibile' : 'Preparazione PDF…'}
          </button>
        </div>
        <ChangeRequest token={token} form={form} setForm={setForm} locked={form.locked}/>
      </Shell>
    )
  }


  if (step === 'review') {
    const zero = lines.filter(l => linePieces(l, sizes) === 0).length
    const off  = lines.filter(l => l.expected && linePieces(l, sizes) !== l.expected && linePieces(l, sizes) > 0).length
    return (
      <Shell clientName={form.client_name}>
        <h2 style={{ fontFamily: serif, fontSize: 26, fontWeight: 500, margin: '0 0 6px' }}>Controlla e invia</h2>
        <div style={{ fontSize: 13, color: C.muted, marginBottom: 16, lineHeight: 1.6 }}>
          Potrai correggerle dallo stesso link finché l'ordine non entra in produzione.
        </div>
        {(zero > 0 || off > 0) && (
          <div style={{ background: C.claySoft, border: `1px solid ${C.clayLine}`, borderRadius: 12, padding: '12px 14px', fontSize: 13, color: C.clay, marginBottom: 14, lineHeight: 1.5 }}>
            {zero > 0 && <div>{zero === 1 ? '1 articolo senza taglie.' : `${zero} articoli senza taglie.`}</div>}
            {off > 0 && <div>{off === 1 ? '1 articolo ha' : `${off} articoli hanno`} un numero di pezzi diverso da quello previsto.</div>}
          </div>
        )}
        <Summary lines={lines} sizes={sizes}/>
        <div style={{ textAlign: 'right', fontSize: 14, margin: '12px 4px 22px', fontVariantNumeric: NUM }}>Totale <b>{total}</b> pezzi</div>

        <section style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 16 }}>
        <label htmlFor="du-contact" style={fieldLabel}>Compilato da *</label>
        <input id="du-contact" style={inputStyle} value={contact} onChange={e => { setContact(e.target.value); touch() }} placeholder="Nome e cognome" autoComplete="name" maxLength={120}/>
        <label htmlFor="du-note" style={{ ...fieldLabel, marginTop: 18 }}>Note (facoltative)</label>
        <textarea id="du-note" style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }} value={note} onChange={e => { setNote(e.target.value); touch() }} placeholder="Indicazioni per noi" maxLength={2000}/>
        </section>

        {submitErr && <div style={{ color: C.clay, fontSize: 13, marginTop: 14 }}>{submitErr}</div>}
        <div style={{ display: 'grid', gap: 10, marginTop: 22 }}>
          <button style={btn(true, submitting)} disabled={submitting} onClick={submit}>{submitting ? 'Invio…' : form.submit_count > 0 ? 'Invia le modifiche' : 'Invia le taglie'}</button>
          <button style={btn(false)} onClick={() => { setStep('edit'); window.scrollTo(0, 0) }}>Torna a modificare</button>
        </div>
      </Shell>
    )
  }

  // "N di M" solo se ogni capo ha i pezzi previsti; altrimenti il totale da solo.
  const expectedTotal = lines.length && lines.every(l => l.expected) ? lines.reduce((n, l) => n + l.expected, 0) : 0
  const saveLabel = { pending: 'Modifiche in corso…', saving: 'Salvataggio…', saved: 'Bozza salvata', error: 'Non salvato · riprova', idle: '' }[save]

  return (<>
    {preview && <PreviewBanner onClose={onClosePreview}/>}
    <Shell clientName={form.client_name}>
      <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.6, marginBottom: 6, textAlign: 'center' }}>
        Inserisci quanti pezzi servono per ogni taglia. Le modifiche si salvano da sole: puoi chiudere e riprendere da questo link.
        {form.expires_at && <> Compilabile fino al <b style={{ color: C.ink }}>{fmtDate(form.expires_at)}</b>.</>}
      </div>

      {lines.map((l, i) => (
        <div key={l.key}>
          {l.kit && (i === 0 || lines[i - 1].kit !== l.kit || lines[i - 1].kitIndex !== l.kitIndex) && <KitHeader name={l.kit}/>}
          {!l.kit && i === 0 && <div style={{ height: 12 }}/>}
          <LineCard line={l} sizes={sizes} setLineSizes={setLineSizes} readOnly={readOnly}/>
        </div>
      ))}

      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, background: C.card, borderTop: `1px solid ${C.line}`, paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div style={{ maxWidth: 640, margin: '0 auto', padding: '14px 20px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 600, fontVariantNumeric: NUM }}>{expectedTotal ? `${total} di ${expectedTotal} pezzi` : `${total} pezzi`}</div>
            <div style={{ fontSize: 12, color: save === 'error' ? C.clay : C.muted, marginTop: 2, minHeight: 15 }}>{preview ? 'Anteprima: campi bloccati' : saveLabel}</div>
          </div>
          {preview
            ? <button style={{ ...btn(true, false), width: 'auto', flexShrink: 0 }} onClick={onClosePreview}>Chiudi anteprima</button>
            : <button style={{ ...btn(true, total === 0), width: 'auto', flexShrink: 0 }} disabled={total === 0}
                onClick={() => { flush(); setStep('review'); window.scrollTo(0, 0) }}>Rivedi e invia</button>}
        </div>
      </div>
    </Shell>
  </>)
}
