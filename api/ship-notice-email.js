// Avviso di spedizione al cliente (ordine o invio campioni) con corriere,
// colli, tracking e contenuto del pacco: email impaginata DOUBLEU inviata
// via Resend dal dominio verificato, con mittente fisso (info@), così non
// dipende dall'account di posta predefinito del dispositivo.
//
// Il testo non arriva dal browser: si ricostruisce qui dai dati della
// spedizione, letti con la sessione di chi invia (stesse regole di accesso
// dell'app). Così dal dominio DOUBLEU non può partire un testo qualsiasi.
// Con preview: true restituisce l'email senza inviarla (anteprima in app).
// Le risposte del cliente e la copia d'archivio vanno all'indirizzo info@.
//
// Configurazione su Vercel: RESEND_API_KEY (obbligatoria), SHIP_NOTICE_FROM
// e SHIP_NOTICE_REPLY_TO (facoltative).

import { createClient } from '@supabase/supabase-js'
import { requireUser } from './_auth.js'
import { noticeText, noticeSubject } from '../src/lib/shipNotice.js'
import { trackingUrl, normalizeCourier, toDate } from '../src/lib/shipping.js'
import { artPieceCount } from '../src/utils/helpers.js'

const SUPABASE_URL = 'https://bixayovstdptbgauvsgm.supabase.co'
const SUPABASE_KEY = 'sb_publishable_pKpjPbw4a0HSEIWbf2ZXvA_svT70I3v'
const DEFAULT_FROM = 'DOUBLEU <info@doubleutennis.com>'
const DEFAULT_REPLY_TO = 'info@doubleutennis.com'
const ORIGIN = "Cava de' Tirreni · Italia"
const EMAIL_RE = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/

const NAVY = '#0f1a33'
const IVORY = '#f4efe6'
const GOLD = '#a8854a'
const INKT = '#1b2440'
const SOFT = '#6b7388'
const RULE = '#e7dfd0'
const SERIF = "Georgia,'Times New Roman',serif"
const SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif"
const MONO = "'SFMono-Regular',Menlo,Consolas,'Courier New',monospace"

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const isItaly = (country) => /^ital/i.test(String(country || 'Italia').trim())
const fmtDate = (str, en) => {
  const d = toDate(str)
  return d ? d.toLocaleDateString(en ? 'en-GB' : 'it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
}
// Pezzi reali di un articolo, come in bolla. In sizes_adult ci sono anche
// __qty (quantità prevista, non è una taglia: non va sommata) e __uni.
export const rowPieces = (a) => artPieceCount({
  sizes: { adult: a.sizes_adult, kids: a.sizes_kids, uni: a.sizes_adult?.__uni },
})

// Avanzamento della spedizione: Preparato ✓ — Spedito ● — Consegnato ○
function tracker(en) {
  const steps = en ? ['Prepared', 'Shipped', 'Delivered'] : ['Preparato', 'Spedito', 'Consegnato']
  const dot = (i) => i === 0
    ? `<div style="width:22px;height:22px;border-radius:11px;background:${NAVY};margin:0 auto;line-height:22px;font-family:${SANS};font-size:12px;color:#f4efe6;text-align:center;">&#10003;</div>`
    : i === 1
      ? `<div style="width:22px;height:22px;border-radius:11px;background:${GOLD};margin:0 auto;line-height:22px;text-align:center;"><span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:#ffffff;vertical-align:middle;"></span></div>`
      : `<div style="width:20px;height:20px;border-radius:11px;border:1px solid #c9bfae;background:#ffffff;margin:0 auto;line-height:20px;font-size:0;">&nbsp;</div>`
  const line = (on) => `<td style="padding:0 6px;"><div style="height:${on ? 2 : 1}px;background:${on ? GOLD : RULE};font-size:0;line-height:1px;">&nbsp;</div></td>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 34px;">
    <tr>
      <td width="18%" align="center">${dot(0)}</td>${line(true)}
      <td width="18%" align="center">${dot(1)}</td>${line(false)}
      <td width="18%" align="center">${dot(2)}</td>
    </tr>
    <tr>${steps.map((s, i) => `<td align="center" style="padding-top:10px;font-family:${SANS};font-size:10px;letter-spacing:2px;text-transform:uppercase;color:${i === 1 ? GOLD : i === 0 ? INKT : '#a9afbd'};font-weight:${i === 1 ? 'bold' : 'normal'};">${s}</td>${i < 2 ? '<td></td>' : ''}`).join('')}</tr>
  </table>`
}

export function buildShipEmail(n, copyFor = null) {
  const en = n.lang === 'en'
  const first = (n.contact || '').trim().split(/\s+/)[0]
  const url = trackingUrl(n.courier, n.tracking)
  const courier = normalizeCourier(n.courier)
  const viaCourier = courier && !['A mano', 'Altro'].includes(courier)
  const date = fmtDate(n.date, en)
  const eyebrow = n.samples ? (en ? 'Samples shipment' : 'Invio campioni') : `${en ? 'Order' : 'Ordine'} ${n.ref}`
  const headline = n.samples
    ? (en ? 'Your samples are on their way' : 'I vostri campioni sono in viaggio')
    : (en ? 'Your order is on its way' : 'Il vostro ordine è in viaggio')
  const forClub = n.club ? (en ? ` for ${n.club}` : ` per ${n.club}`) : ''
  const intro = n.samples
    ? (en ? `the DOUBLEU samples${forClub} have left our workshop in Italy and are on their way to you.`
          : `i campioni DOUBLEU${forClub} sono partiti dal nostro laboratorio e sono in viaggio verso di voi.`)
    : (en ? `your DOUBLEU order${forClub} has left our workshop in Italy and is on its way to you.`
          : `il vostro ordine DOUBLEU${forClub} è partito dal nostro laboratorio ed è in viaggio verso di voi.`)
  const label = [
    date ? [en ? 'Shipped on' : 'Data di spedizione', date] : null,
    viaCourier ? [en ? 'Carrier' : 'Corriere', courier] : null,
    n.packages ? [en ? 'Parcels' : 'Colli', String(n.packages)] : null,
  ].filter(Boolean)
  const items = n.items || []
  const preheader = n.tracking
    ? (en ? `Tracking ${n.tracking}${viaCourier ? ' · ' + courier : ''}` : `Spedizione ${n.tracking}${viaCourier ? ' · ' + courier : ''}`)
    : headline
  const cell = `font-family:${SANS};font-size:9px;letter-spacing:2px;color:${SOFT};text-transform:uppercase;`

  const html = `<!doctype html>
<html lang="${en ? 'en' : 'it'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>DOUBLEU</title>
<style>@media (max-width:480px){.du-body{padding:34px 22px 30px !important}.du-h1{font-size:26px !important}}</style></head>
<body style="margin:0;padding:0;background:${IVORY};-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${IVORY};">${esc(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${IVORY};">
    <tr><td align="center" style="padding:28px 12px 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
        ${copyFor ? `<tr><td style="padding:0 0 14px;">
          <div style="background:#ffffff;border:1px dashed ${GOLD};border-radius:6px;padding:12px 16px;font-family:${SANS};font-size:12px;color:${SOFT};line-height:1.5;">
            <b style="color:${GOLD};letter-spacing:1px;text-transform:uppercase;font-size:10px;">Copia d'archivio</b> · inviata a <b style="color:${INKT};">${esc(copyFor.to)}</b> il ${esc(copyFor.at)}
          </div></td></tr>` : ''}
        <tr><td align="center" bgcolor="${NAVY}" style="background:${NAVY};padding:36px 24px 30px;border-radius:4px 4px 0 0;">
          <div style="font-family:${SERIF};font-size:32px;letter-spacing:12px;color:#f4efe6;padding-left:12px;">DOUBLEU</div>
          <div style="width:44px;height:1px;background:${GOLD};margin:16px auto 12px;font-size:0;line-height:1px;">&nbsp;</div>
          <div style="font-family:${SANS};font-size:9px;letter-spacing:4px;color:#c8b48c;text-transform:uppercase;padding-left:4px;">${en ? 'Shipping notice' : 'Avviso di spedizione'}</div>
        </td></tr>
        <tr><td class="du-body" bgcolor="#ffffff" style="background:#ffffff;padding:44px 40px 38px;border-left:1px solid ${RULE};border-right:1px solid ${RULE};">
          <div style="font-family:${SANS};font-size:10px;letter-spacing:3px;color:${GOLD};text-transform:uppercase;text-align:center;">${esc(eyebrow)}</div>
          <div class="du-h1" style="font-family:${SERIF};font-size:30px;line-height:1.2;color:${INKT};text-align:center;margin:12px 0 32px;">${esc(headline)}</div>
          ${tracker(en)}
          <p style="margin:0 0 12px;font-family:${SANS};font-size:15px;line-height:1.65;color:${INKT};">${en ? 'Dear' : 'Gentile'} ${esc(first || (en ? 'customer' : 'cliente'))},</p>
          <p style="margin:0 0 32px;font-family:${SANS};font-size:15px;line-height:1.65;color:#3d465e;">${esc(intro)}</p>

          <!-- Etichetta di spedizione -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${INKT};border-radius:4px;margin:0 0 30px;">
            <tr><td colspan="2" bgcolor="${NAVY}" style="background:${NAVY};padding:9px 18px;border-radius:3px 3px 0 0;font-family:${SANS};font-size:9px;letter-spacing:3px;color:#c8b48c;text-transform:uppercase;">${en ? 'Shipping label' : 'Etichetta di spedizione'}</td></tr>
            <tr>
              <td width="50%" valign="top" style="padding:16px 18px;border-bottom:1px dashed #c9bfae;border-right:1px dashed #c9bfae;"><div style="${cell}">${en ? 'From' : 'Da'}</div><div style="font-family:${SERIF};font-size:15px;color:${INKT};margin-top:6px;line-height:1.35;">DOUBLEU<br><span style="font-family:${SANS};font-size:12px;color:${SOFT};">${esc(ORIGIN)}</span></div></td>
              <td width="50%" valign="top" style="padding:16px 18px;border-bottom:1px dashed #c9bfae;"><div style="${cell}">${en ? 'To' : 'A'}</div><div style="font-family:${SERIF};font-size:15px;color:${INKT};margin-top:6px;line-height:1.35;">${esc(n.club || n.contact || (en ? 'Customer' : 'Cliente'))}</div></td>
            </tr>
            ${label.length ? `<tr><td colspan="2" style="padding:0;border-bottom:1px dashed #c9bfae;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                ${label.map(([k, v], i) => `<td valign="top" style="padding:14px 18px;${i ? 'border-left:1px dashed #c9bfae;' : ''}"><div style="${cell}">${esc(k)}</div><div style="font-family:${SERIF};font-size:15px;color:${INKT};margin-top:6px;">${esc(v)}</div></td>`).join('')}
              </tr></table></td></tr>` : ''}
            ${n.tracking ? `<tr><td colspan="2" align="center" style="padding:18px 18px 20px;">
              <div style="${cell}">${en ? 'Tracking number' : 'Numero di spedizione'}</div>
              <div style="font-family:${MONO};font-size:22px;letter-spacing:4px;color:${INKT};font-weight:bold;margin-top:8px;">${esc(n.tracking)}</div>
              <div style="margin:10px auto 0;width:220px;height:26px;background:repeating-linear-gradient(90deg,${INKT} 0 2px,transparent 2px 4px,${INKT} 4px 5px,transparent 5px 8px,${INKT} 8px 11px,transparent 11px 13px);opacity:.85;font-size:0;line-height:0;">&nbsp;</div>
            </td></tr>` : ''}
          </table>

          ${url ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto ${courier === 'BRT' ? '12px' : '36px'};">
            <tr><td align="center" bgcolor="${GOLD}" style="background:${GOLD};border-radius:2px;">
              <a href="${esc(url)}" style="display:inline-block;padding:17px 32px;white-space:nowrap;font-family:${SANS};font-size:12px;letter-spacing:3px;text-transform:uppercase;font-weight:bold;color:#ffffff;text-decoration:none;">${en ? 'Track your shipment' : 'Segui la spedizione'}&nbsp;&rarr;</a>
            </td></tr>
          </table>
          ${courier === 'BRT' ? `<p style="margin:0 0 36px;font-family:${SANS};font-size:12px;color:#9aa1b1;line-height:1.6;text-align:center;">${en ? 'On the BRT page, enter the tracking number shown above.' : 'Sulla pagina BRT inserite il numero di spedizione indicato sopra.'}</p>` : ''}` : ''}
          ${items.length ? `<div style="font-family:${SANS};font-size:10px;letter-spacing:3px;color:${GOLD};text-transform:uppercase;margin:0 0 4px;">${en ? 'In this parcel' : 'Nel pacco'}</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 32px;">
            ${items.map(it => `<tr>
              <td style="padding:13px 0;border-bottom:1px solid ${RULE};font-family:${SERIF};font-size:16px;color:${INKT};">${esc(it.name)}${it.color ? `<span style="font-family:${SANS};font-size:12px;color:${SOFT};"> · ${esc(it.color)}</span>` : ''}</td>
              <td align="right" style="padding:13px 0;border-bottom:1px solid ${RULE};font-family:${SANS};font-size:13px;color:${SOFT};white-space:nowrap;">${it.pieces ? `${it.pieces} ${en ? 'pcs' : 'pz'}` : ''}</td>
            </tr>`).join('')}
          </table>` : ''}
          <p style="margin:0;font-family:${SANS};font-size:14px;line-height:1.65;color:#3d465e;">${en ? 'For anything you need, simply reply to this email: we will be happy to help.' : 'Per qualsiasi necessità rispondete pure a questa email: saremo felici di aiutarvi.'}</p>
          <p style="margin:24px 0 0;font-family:${SERIF};font-size:18px;font-style:italic;color:${INKT};">${en ? 'Thank you for choosing DOUBLEU.' : 'Grazie per aver scelto DOUBLEU.'}</p>
          <p style="margin:6px 0 0;font-family:${SANS};font-size:11px;letter-spacing:2px;color:${GOLD};text-transform:uppercase;">${en ? 'The DOUBLEU team' : 'Il team DOUBLEU'}</p>
        </td></tr>
        <tr><td bgcolor="${GOLD}" style="background:${GOLD};height:3px;font-size:0;line-height:3px;border-radius:0 0 4px 4px;">&nbsp;</td></tr>
        <tr><td align="center" style="padding:26px 16px 0;font-family:${SANS};font-size:11px;letter-spacing:1px;color:#8d93a3;line-height:1.8;">
          <span style="font-family:${SERIF};letter-spacing:5px;color:${INKT};font-size:13px;">DOUBLEU</span><br>
          ${en ? 'Technical sportswear for tennis, padel &amp; pickleball · Handcrafted in Italy' : 'Abbigliamento tecnico per tennis, padel e pickleball · Made in Italy'}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`
  const text = [...(copyFor ? [`[COPIA D'ARCHIVIO — inviata a ${copyFor.to} il ${copyFor.at}]`, ''] : []), noticeText(n),
    ...(items.length ? ['', en ? 'In this parcel:' : 'Nel pacco:', ...items.map(it => `- ${it.name}${it.color ? ' · ' + it.color : ''}${it.pieces ? ` (${it.pieces} ${en ? 'pcs' : 'pz'})` : ''}`)] : [])].join('\n')
  return { html, text }
}

async function loadNotice(supabase, { kind, orderId, deliveryId, sampleId }) {
  if (kind === 'ordine') {
    const { data: o, error } = await supabase.from('orders')
      .select('id, client, client_contact, client_country, deliveries').eq('id', String(orderId || '')).maybeSingle()
    if (error) throw new Error(`Supabase: ${error.message}`)
    const d = (o?.deliveries || []).find(x => x.id === deliveryId)
    if (!d) return null
    let items = []
    const ids = d.articles || []
    if (ids.length) {
      const { data: arts } = await supabase.from('articles')
        .select('id, description, color, sizes_adult, sizes_kids').in('id', ids)
      items = (arts || []).map(a => ({ name: a.description || '—', color: a.color || '', pieces: rowPieces(a) }))
    }
    return { lang: isItaly(o.client_country) ? 'it' : 'en', contact: o.client_contact || '', club: o.client || '', ref: o.id,
      date: d.date, courier: d.courier, tracking: d.tracking, packages: d.packages, items }
  }
  if (kind === 'campioni') {
    const { data: sh, error } = await supabase.from('sample_shipments')
      .select('id, client_id, prospect_id, recipient_name, contact_name, shipped_date, carrier, tracking').eq('id', sampleId).maybeSingle()
    if (error) throw new Error(`Supabase: ${error.message}`)
    if (!sh) return null
    let country = '', contact = sh.contact_name || ''
    if (sh.client_id) {
      const { data: c } = await supabase.from('clients').select('country, contact').eq('id', sh.client_id).maybeSingle()
      country = c?.country || ''; contact = contact || c?.contact || ''
    } else if (sh.prospect_id) {
      const { data: p } = await supabase.from('prospects').select('country, contact_name').eq('id', sh.prospect_id).maybeSingle()
      country = p?.country || ''; contact = contact || p?.contact_name || ''
    }
    return { lang: isItaly(country) ? 'it' : 'en', samples: true, contact, club: sh.recipient_name || '', ref: null,
      date: sh.shipped_date, courier: sh.carrier, tracking: sh.tracking, packages: null, items: [] }
  }
  return null
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Metodo non consentito' })
  }
  const user = await requireUser(req, res)
  if (!user) return

  const { to, preview, ...ref } = req.body || {}
  const recipient = String(to || '').trim()
  if (!EMAIL_RE.test(recipient)) return res.status(400).json({ error: 'Indirizzo email non valido' })
  try {
    const jwt = (req.headers.authorization || '').slice(7)
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    })
    const n = await loadNotice(supabase, ref)
    if (!n) return res.status(404).json({ error: 'Spedizione non trovata: salva l\'ordine e riprova' })

    const { html, text } = buildShipEmail(n)
    const from = (process.env.SHIP_NOTICE_FROM || '').trim() || DEFAULT_FROM
    const replyTo = (process.env.SHIP_NOTICE_REPLY_TO || '').trim() || DEFAULT_REPLY_TO
    const subject = noticeSubject(n)
    if (preview) return res.status(200).json({ from, to: recipient, replyTo, subject, html })

    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) return res.status(500).json({ error: 'Invio email non configurato: manca RESEND_API_KEY su Vercel' })
    const send = (body) => fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const r = await send({ from, to: [recipient], subject, html, text, reply_to: [replyTo], tags: [{ name: 'tipo', value: 'avviso_spedizione' }] })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) {
      console.error('ship-notice-email: Resend', r.status, data)
      return res.status(502).json({ error: 'Resend ha rifiutato l\'invio', detail: String(data.message || r.status).slice(0, 300) })
    }
    // Registro: questa spedizione risulta avvisata (pulsante verde in app).
    // Un errore qui non annulla l'invio, già partito.
    const { data: logged, error: logErr } = await supabase.from('ship_notices').insert({
      kind: ref.kind,
      order_id: ref.kind === 'ordine' ? String(ref.orderId) : null,
      delivery_id: ref.kind === 'ordine' ? String(ref.deliveryId) : null,
      sample_id: ref.kind === 'campioni' ? ref.sampleId : null,
      channel: 'email', recipient, sent_by: user.email || null, resend_id: data.id || null,
    }).select().single()
    if (logErr) console.error('ship-notice-email: registro', logErr)

    // Copia d'archivio all'indirizzo aziendale (lo stesso delle risposte)
    const at = new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    const c = buildShipEmail(n, { to: recipient, at })
    const rc = await send({ from, to: [replyTo], subject: `Copia · ${subject} · inviata a ${recipient}`, html: c.html, text: c.text, tags: [{ name: 'tipo', value: 'avviso_spedizione_copia' }] })
      .catch(e => { console.error('ship-notice-email: copia', e); return null })
    return res.status(200).json({ id: data.id, copy: rc && rc.ok ? 'sent' : 'error', copyTo: replyTo, notice: logged || null })
  } catch (err) {
    console.error('ship-notice-email: errore imprevisto', err)
    return res.status(500).json({ error: 'Errore imprevisto nell\'invio', detail: String(err && err.message || err).slice(0, 300) })
  }
}
