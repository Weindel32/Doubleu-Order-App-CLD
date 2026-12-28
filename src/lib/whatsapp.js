// Link a una chat WhatsApp col messaggio pronto. Sul Mac apre direttamente
// l'app (whatsapp://): wa.me passerebbe da una pagina del browser. Altrove
// resta wa.me, che su iPhone e Android apre gia' l'app da solo.
// L'iPad si presenta come Mac: lo distingue lo schermo touch.
export function isMacDesktop(nav = globalThis.navigator) {
  return /Macintosh/.test(nav?.userAgent || '') && !(nav.maxTouchPoints > 1)
}

// tel gia' in formato internazionale senza + (intlPhone)
export function whatsappUrl(tel, text = '', nav) {
  const msg = text ? encodeURIComponent(text) : ''
  if (isMacDesktop(nav)) return `whatsapp://send?phone=${tel}${msg && `&text=${msg}`}`
  return `https://wa.me/${tel}${msg && `?text=${msg}`}`
}

// Nuova scheda solo per il web: con l'app resterebbe una scheda vuota.
export const whatsappTarget = (href) => (href?.startsWith('https:') ? '_blank' : undefined)
