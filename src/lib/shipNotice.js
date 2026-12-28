// ─── Avviso di spedizione al cliente ─────────────────────────────
// Messaggio "la merce è partita" con corriere, colli e numero di tracking,
// da mandare su WhatsApp o per email (inviata dal server via Resend,
// api/ship-notice-email.js, che rilegge la spedizione da `send`).
// In inglese per i destinatari fuori dall'Italia (come le bolle campioni).

import { intlPhone } from './phone.js'
import { whatsappUrl } from './whatsapp.js'
import { normalizeCourier, trackingUrl, toDate } from './shipping.js'
import { recipientCountry } from '../utils/samples.js'

const fmt = (str) => {
  const d = toDate(str)
  return d ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` : ''
}

// Destinatario e dati della spedizione per una riga di shipmentRows
// (src/lib/shipping.js) o per una spedizione di un ordine.
export function orderNotice(order, delivery) {
  return {
    lang: /^ital/i.test((order.clientCountry || 'Italia').trim()) ? 'it' : 'en',
    contact: order.clientContact || '', phone: order.clientPhone || '', email: order.clientEmail || '', club: order.client || '',
    ref: order.id, date: delivery.date, courier: delivery.courier, tracking: delivery.tracking, packages: delivery.packages,
    send: { kind: 'ordine', orderId: order.id, deliveryId: delivery.id },
  }
}

export function sampleNotice(sh, clients = [], prospects = []) {
  const c = sh.client_id ? clients.find(x => x.id === sh.client_id) : null
  const p = !c && sh.prospect_id ? prospects.find(x => x.id === sh.prospect_id) : null
  return {
    lang: /^ital/i.test((recipientCountry(sh, clients, prospects) || 'Italia').trim()) ? 'it' : 'en', samples: true,
    contact: sh.contact_name || c?.contact || p?.contact_name || '',
    phone: c?.phone || p?.contact_phone || '', email: c?.email || p?.contact_email || '', club: sh.recipient_name || '',
    ref: null, date: sh.shipped_date, courier: sh.carrier, tracking: sh.tracking, packages: null,
    send: { kind: 'campioni', sampleId: sh.id },
  }
}

export function noticeText(n) {
  const first = (n.contact || '').trim().split(/\s+/)[0]
  const courier = normalizeCourier(n.courier)
  const viaCourier = courier && !['A mano', 'Altro'].includes(courier)
  const url = trackingUrl(n.courier, n.tracking)
  const date = fmt(n.date)
  const colli = n.packages ? (n.lang === 'en' ? `${n.packages} parcel${n.packages == 1 ? '' : 's'}` : `${n.packages} coll${n.packages == 1 ? 'o' : 'i'}`) : ''
  if (n.lang === 'en') {
    const what = n.samples ? 'the DOUBLEU samples' : `your DOUBLEU order ${n.ref}`
    return [
      `Hi${first ? ' ' + first : ''},`,
      `${what} ${n.samples ? 'were' : 'was'} shipped${date ? ' on ' + date : ''}${viaCourier ? ' with ' + courier : ''}${colli ? ' (' + colli + ')' : ''}.`,
      n.tracking ? `Tracking number: ${n.tracking}` : null,
      url ? `Track it here: ${url}` : null,
      '',
      'Best regards,',
      'DOUBLEU',
    ].filter(l => l !== null).join('\n')
  }
  const what = n.samples ? 'i campioni DOUBLEU sono partiti' : `il vostro ordine DOUBLEU ${n.ref} è partito`
  return [
    `Ciao${first ? ' ' + first : ''},`,
    `${what}${date ? ' il ' + date : ''}${viaCourier ? ' con ' + courier : ''}${colli ? ' (' + colli + ')' : ''}.`,
    n.tracking ? `Numero di spedizione: ${n.tracking}` : null,
    url ? `Potete seguirlo qui: ${url}` : null,
    '',
    'Un saluto,',
    'DOUBLEU',
  ].filter(l => l !== null).join('\n')
}

// Messaggio WhatsApp in stile DOUBLEU: solo testo con la formattazione di
// WhatsApp (*grassetto*, _corsivo_, ```monospazio``` per il tracking),
// barra di avanzamento, numero e link del corriere.
const MONTHS = {
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
}
export function whatsappText(n) {
  const en = n.lang === 'en'
  const first = (n.contact || '').trim().split(/\s+/)[0]
  const courier = normalizeCourier(n.courier)
  const viaCourier = courier && !['A mano', 'Altro'].includes(courier)
  const url = trackingUrl(n.courier, n.tracking)
  const d = toDate(n.date)
  const day = d ? (en ? `${d.getDate()} ${MONTHS.en[d.getMonth()]}` : `${d.getDate()} ${MONTHS.it[d.getMonth()]}`) : ''
  const club = (n.club || '').trim()
  let sentence
  if (en) {
    const what = n.samples ? `the DOUBLEU samples${club ? ' for ' + club : ''}` : `your DOUBLEU order *${n.ref}*${club ? ' for ' + club : ''}`
    sentence = `${what} left our workshop${day ? ' on ' + day : ''} and ${n.samples ? 'are' : 'is'} on ${n.samples ? 'their' : 'its'} way to you${viaCourier ? ' with ' + courier : ''}.`
  } else {
    const what = n.samples ? `i campioni DOUBLEU${club ? ' per ' + club : ''} sono partiti` : `il vostro ordine *${n.ref}*${club ? ' per ' + club : ''} è partito`
    sentence = `${what}${day ? ' il ' + day : ''} dal nostro laboratorio ${n.samples ? 'e sono' : 'ed è'} in viaggio verso di voi${viaCourier ? ' con ' + courier : ''}.`
  }
  return [
    '*D O U B L E U*',
    en ? '_Shipping notice_' : '_Avviso di spedizione_',
    '',
    first ? `${en ? 'Dear' : 'Gentile'} ${first},` : (en ? 'Hello,' : 'Buongiorno,'),
    sentence,
    '',
    en ? '● *Shipped*  ───  ○ Delivered' : '● *Spedito*  ───  ○ Consegnato',
    ...(n.tracking ? ['', `${en ? 'Tracking number' : 'Numero di spedizione'}: \`\`\`${n.tracking}\`\`\``] : []),
    ...(url ? [en ? 'Track it here:' : 'Potete seguirla qui:', url] : []),
    '',
    en ? 'For anything you need, simply reply here.' : 'Per qualsiasi necessità rispondete pure qui.',
    '',
    en ? '_Thank you for choosing DOUBLEU._' : '_Grazie per aver scelto DOUBLEU._',
    en ? 'The DOUBLEU team' : 'Il team DOUBLEU',
  ].join('\n')
}

export function noticeSubject(n) {
  if (n.lang === 'en') return n.samples ? 'DOUBLEU · Samples shipped' : `DOUBLEU · Order ${n.ref} shipped`
  return n.samples ? 'DOUBLEU · Campioni spediti' : `DOUBLEU · Ordine ${n.ref} spedito`
}

// Link WhatsApp pronto (null senza numero) e indirizzo email ripulito
// (null se manca o non è un indirizzo valido)
export function noticeLinks(n) {
  const tel = intlPhone(n.phone)
  const email = (n.email || '').trim()
  return {
    whatsapp: tel ? whatsappUrl(tel, whatsappText(n)) : null,
    email: /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/.test(email) ? email : null,
  }
}
