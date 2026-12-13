import { showAlert } from '../components/ConfirmDialog.jsx'

// jsPDF si carica solo quando serve. Dopo un deploy, una scheda aperta da
// prima chiede un file che non esiste più e l'import fallisce: lo diciamo
// invece di non fare nulla. Di solito main.jsx ricarica già la pagina
// (vite:preloadError); il messaggio copre il caso in cui la ricarica è
// già stata tentata.
export async function loadJsPdf() {
  try {
    return await import('jspdf')
  } catch (err) {
    // Rimandato di un giro: i chiamanti mostrano già un loro avviso generico
    // («PDF non creato»), questo deve stare sopra perché dice cosa fare.
    setTimeout(() => showAlert({
      title: 'PDF non disponibile',
      body: ['Non riesco a caricare il generatore PDF: probabilmente è uscita una nuova versione dell\'app.', 'Ricarica la pagina e riprova.'],
    }), 0)
    throw err
  }
}
