import React, { lazy, Suspense, useState } from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import { INK } from './tokens.js'

// /taglie/<token> (e il vecchio /m/<token>): modulo taglie del cliente, pubblico e senza login. Tutto
// il resto e' l'app interna. Caricati separatamente: chi apre il link dal
// telefono non scarica l'intera app.
const App             = lazy(() => import('./App.jsx'))
const ReloadNotice    = lazy(() => import('./components/ReloadApp.jsx').then(m => ({ default: m.ReloadNotice })))
const ClientOrderForm = lazy(() => import('./pages/ClientOrderForm.jsx'))
const Courtesy        = lazy(() => import('./pages/Courtesy.jsx'))

// Dopo un deploy i file a caricamento differito della versione precedente
// non esistono più: una scheda aperta da prima fallisce l'import (schermata
// nera, PDF che non parte). Vite lo segnala con 'vite:preloadError':
// ricarichiamo una volta per prendere la versione nuova. La guardia in
// sessionStorage evita i cicli se il file manca anche dopo la ricarica;
// scade dopo un minuto, così un deploy successivo nella stessa scheda
// viene ancora gestito.
const RELOAD_KEY = 'du-preload-reload'
window.addEventListener('vite:preloadError', () => {
  let last = 0
  try { last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0 } catch { /* privata */ }
  if (Date.now() - last < 60_000) return   // già ricaricato: lascia passare l'errore
  try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())) } catch { return }
  window.location.reload()
})

const formToken = window.location.pathname.match(/^\/(?:taglie|m)\/([A-Za-z0-9]{20,64})\/?$/)?.[1]

// Chi apre l'indirizzo nudo senza essere collegato vede la pagina di
// cortesia, non la schermata di accesso dell'app interna. Si va dritti
// all'app se: c'e' gia' una sessione, il dispositivo ha usato «Accesso
// staff», o l'indirizzo porta parametri (?accesso, link di recupero
// password di Supabase con ?code= o #access_token).
const STAFF_KEY = 'du-staff'
const store = {
  get: (k) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* privata */ } },
  hasSession: () => {
    try { return Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)) } catch { return false }
  },
}
const showCourtesy = !formToken
  && window.location.pathname === '/'
  && !window.location.search && !window.location.hash
  && !store.hasSession() && !store.get(STAFF_KEY)

function Root() {
  const [courtesy, setCourtesy] = useState(showCourtesy)
  if (formToken) return <ClientOrderForm token={formToken} />
  if (courtesy) return <Courtesy onStaff={() => {
    store.set(STAFF_KEY, '1')
    document.body.style.background = ''
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', INK)
    document.title = 'DOUBLEU · Order App'
    setCourtesy(false)
  }} />
  return <><App /><ReloadNotice /></>
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      <Root />
    </Suspense>
  </React.StrictMode>
)
