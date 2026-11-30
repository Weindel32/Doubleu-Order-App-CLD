// ─── BRAND TOKENS ────────────────────────────────────────────────
export const NAVY    = '#0c1630'
export const CREAM   = '#f5f0e8'
export const CLAY    = '#c4623a'
// Oro più luminoso: resta la stessa tinta del brand ma come testo
// sulle card supera 5.3:1 (prima 4.3, sotto la soglia di leggibilità).
export const GOLD    = '#d2ae6f'
export const MUTED   = '#c6d1e8'
export const GREEN   = '#4a9e6e'
// Clay e verde restano pieni per bottoni, card e badge (testo bianco sopra);
// come testo su sfondo scuro servono le varianti chiare, sopra 4.5:1 anche
// sulle card (il clay pieno come testo era a 2.95).
export const CLAY_TEXT  = '#ee9670'
export const GREEN_TEXT = '#62c08b'
export const WHITE   = '#ffffff'
// Sfondo pieno e distinto invece di un overlay quasi impercettibile sopra
// NAVY: una card deve staccarsi subito dallo sfondo pagina, non intuirsi.
export const SURFACE = '#2b3963'
export const BORDER  = 'rgba(255,255,255,0.22)'

// ─── ORDER STATUS ─────────────────────────────────────────────────
export const ORDER_STATUSES = ['PREVENTIVO', 'CONFERMATO', 'IN PRODUZIONE', 'CONSEGNA PARZIALE', 'CONSEGNATO', 'ANNULLATO']

// ─── QUOTE LOSS REASONS ──────────────────────────────────────────
export const LOSS_REASONS = [
  'Prezzo',
  'Tempi di consegna',
  'Cliente non risponde',
  'Scelto altro fornitore',
  'Budget annullato',
  'Altro',
]

// `solid` è il colore pieno usato dai badge di stato (badgeStyle): scurito
// rispetto al colore "di famiglia" (usato altrove come tinta/testo) quanto
// basta perché il testo bianco sopra resti leggibile — verificato a un
// contrasto reale di almeno 4.5:1, non semplicemente più scuro a occhio.
export const STATUS_COLORS = {
  'PREVENTIVO':        { bg: 'rgba(196,98,58,0.25)',  color: '#ee9670', border: 'rgba(196,98,58,0.55)',  solid: '#b85c37' },
  'CONFERMATO':        { bg: 'rgba(184,150,90,0.22)', color: '#d2ae6f', border: 'rgba(184,150,90,0.5)', solid: '#8c7244' },
  'IN PRODUZIONE':     { bg: 'rgba(90,130,184,0.25)', color: '#8fbcf0', border: 'rgba(90,130,184,0.55)', solid: '#53769e' },
  'CONSEGNA PARZIALE': { bg: 'rgba(180,140,50,0.25)', color: '#f0d47e', border: 'rgba(180,140,50,0.55)', solid: '#877540' },
  'CONSEGNATO':        { bg: 'rgba(74,158,110,0.25)', color: '#62c08b', border: 'rgba(74,158,110,0.55)', solid: '#3d825a' },
  'ANNULLATO':         { bg: 'rgba(138,143,156,0.22)', color: '#a3abba', border: 'rgba(138,143,156,0.55)', solid: '#6f747e' },
}

// ─── CONSTANTS ───────────────────────────────────────────────────
export const ADULT_SIZES  = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
export const KIDS_SIZES   = ['4', '6', '8', '10', '12', '14', '16']
export const CATEGORIES = ['Hoodie', 'Zip Hoodie', 'Sweatshirt', 'T-Shirt PRF', 'T-Shirt Cot', 'Polo', 'T-Shirt Ws', 'T-Shirt Bsc', 'Short', 'Skirt', 'Dress', 'Sweatpants', 'Giacca', 'Cap BSC', 'Cap PRF', 'Altro']
// Premium: prodotto DOUBLEU tecnico e personalizzato. Basic: poca
// personalizzazione e materiali economici (in parte acquistato già fatto).
// LS24: catalogo del fornitore LS. WFox/Surfaces: collezioni dedicate.
// Stessi nomi del Kit Builder: una linea, un nome solo in tutte le app.
export const LINES = ['Premium', 'Basic', 'WFox', 'Surfaces', 'LS24']

// Opzioni di un menu che includono anche il valore già salvato quando non è
// più in elenco (es. una linea dismessa su un ordine vecchio): altrimenti il
// menu mostra la prima voce ma salva il valore vecchio senza che si veda.
export const withCurrent = (list, value) => (value && !list.includes(value) ? [...list, value] : list)
export const PRICING_MODES = ['kit', 'singolo']

// ─── SHARED STYLES ───────────────────────────────────────────────
export const s = {
  app: { display: 'flex', minHeight: '100vh', background: NAVY, color: CREAM },
  sidebar: {
    width: 220, background: '#070f24', borderRight: `1px solid ${BORDER}`,
    display: 'flex', flexDirection: 'column', padding: '28px 0', flexShrink: 0,
    position: 'sticky', top: 0, height: '100vh',
  },
  logo: { padding: '0 24px 28px', borderBottom: `1px solid rgba(184,150,90,0.25)`, marginBottom: 8 },
  logoMark: { fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 600, color: CREAM, letterSpacing: 4, lineHeight: 1 },
  logoSub: { fontSize: 11, letterSpacing: 2, color: GOLD, marginTop: 5, textTransform: 'uppercase' },
  navItem: (active) => ({
    padding: '11px 24px', fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase',
    color: active ? CREAM : MUTED, cursor: 'pointer',
    borderLeft: active ? `2px solid ${GOLD}` : '2px solid transparent',
    background: active ? 'rgba(184,150,90,0.16)' : 'transparent',
    transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 10,
  }),
  main: { flex: 1, overflow: 'auto', padding: '40px 48px', maxWidth: 'calc(100vw - 220px)' },
  pageTitle: { fontFamily: "'Cormorant Garamond', serif", fontSize: 34, fontWeight: 300, color: CREAM, letterSpacing: 2, marginBottom: 4 },
  pageSub: { fontSize: 11, letterSpacing: 2, color: GOLD, textTransform: 'uppercase', marginBottom: 36 },
  topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 36 },
  card: { background: SURFACE, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '24px 28px', marginBottom: 16 },
  cardTitle: { fontSize: 11, letterSpacing: 2, color: GOLD, textTransform: 'uppercase', marginBottom: 16 },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 },
  grid3: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginBottom: 16 },
  grid4: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16, marginBottom: 16 },
  statCard: (accent) => ({
    background: accent ? CLAY : SURFACE,
    border: accent ? 'none' : `1px solid ${BORDER}`,
    borderRadius: 10, padding: '24px 28px',
  }),
  statLabel: { fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', color: MUTED, marginBottom: 8 },
  statValue: { fontFamily: "'Cormorant Garamond', serif", fontSize: 38, fontWeight: 300, color: CREAM, lineHeight: 1.1 },
  statSub: { fontSize: 12, color: GOLD, marginTop: 6, letterSpacing: 1 },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', padding: '10px 14px', fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', color: GOLD, borderBottom: `1px solid rgba(184,150,90,0.45)` },
  td: { padding: '14px', fontSize: 12, color: CREAM, borderBottom: `1px solid rgba(255,255,255,0.1)`, letterSpacing: 0.5, lineHeight: 1.5 },
  divider: { height: 1, background: `linear-gradient(90deg, rgba(184,150,90,0.45), transparent)`, margin: '28px 0' },
  input: {
    background: 'rgba(255,255,255,0.08)', border: `1px solid ${BORDER}`, borderRadius: 4,
    padding: '10px 14px', color: CREAM, fontSize: 12, letterSpacing: 0.5,
    outline: 'none', width: '100%', colorScheme: 'dark',
  },
  label: { fontSize: 11, letterSpacing: 1.5, color: MUTED, textTransform: 'uppercase', marginBottom: 6, display: 'block' },
}

// Tinta piena e testo bianco, non più sfondo trasparente + testo colorato:
// un badge di stato deve leggersi a colpo d'occhio in una tabella densa.
export const badgeStyle = (status) => {
  const sc = STATUS_COLORS[status] || STATUS_COLORS['PREVENTIVO']
  return {
    display: 'inline-block', padding: '3px 10px', borderRadius: 2,
    fontSize: 11, letterSpacing: 1.5, fontWeight: 700,
    background: sc.solid, color: WHITE, border: 'none',
  }
}

export const btnStyle = (primary) => ({
  padding: '10px 24px', borderRadius: 3, border: 'none', cursor: 'pointer',
  fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', fontWeight: 600,
  background: primary ? CLAY : 'rgba(255,255,255,0.1)',
  color: primary ? WHITE : CREAM, transition: 'all 0.2s',
})

export const btnGoldStyle = {
  padding: '10px 24px', borderRadius: 3, border: `1px solid ${GOLD}`,
  cursor: 'pointer', fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase',
  fontWeight: 600, background: 'transparent', color: GOLD,
}
