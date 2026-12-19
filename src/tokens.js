// ─── BRAND TOKENS ────────────────────────────────────────────────
// Palette del redesign (design-handoff/DESIGN.md §2): un solo accento
// (ottone), la terracotta solo per ritardi e allerte.
export const INK            = '#0B1120' // sfondo pagina
export const SURFACE        = '#0E1628' // card, tabelle, pannelli
export const SURFACE_2      = '#111A2E' // campi input, ricerca
export const RAISED         = '#1A2540' // segmento attivo, traccia barre, menu sospesi
export const SIDEBAR        = '#1C2740'
export const SIDEBAR_ACTIVE = '#2B3859'
export const SIDEBAR_HOVER  = '#243150'
export const CREAM          = '#EDE8DF' // testo primario
export const MUTED          = '#A7AFBF' // testo secondario
export const FAINT          = '#8A93A6' // etichette, meta (minimo per testo)
export const NAV_TEXT       = '#C9CFDB'
export const NAV_LABEL      = '#A3ACBF'
export const BRASS          = '#C9A86A' // bottone principale, barre, link
export const BRASS_HOVER    = '#E2C68E'
export const ALERT          = '#E08A5E' // ritardi, scadenze superate, errori
export const SUCCESS        = '#7FBF9A' // incassato, consegnato, salvato
export const STEEL          = '#6E7DA0' // stati neutri, seconde serie
export const CANCELLED      = '#5F6878' // pallino "Annullato"
export const ROW_HOVER      = '#121B2F'
export const LINE           = 'rgba(237,232,223,0.08)'  // bordi card e tabelle
export const LINE_SOFT      = 'rgba(237,232,223,0.07)'  // separatori tra righe
export const LINE_STRONG    = 'rgba(237,232,223,0.14)'  // bordo bottoni secondari
export const ICON_BORDER    = 'rgba(237,232,223,0.1)'   // bottoni icona ⋯
export const CHIP_BORDER    = 'rgba(237,232,223,0.12)'  // chip di stato
export const FOCUS_RING     = 'rgba(201,168,106,0.35)'
// Tinte tenui per avvisi ed esiti (sfondo e bordo), mai riempimenti pieni.
export const ALERT_SOFT     = 'rgba(224,138,94,0.12)'
export const ALERT_LINE     = 'rgba(224,138,94,0.4)'
export const SUCCESS_SOFT   = 'rgba(127,191,154,0.12)'
export const SUCCESS_LINE   = 'rgba(127,191,154,0.4)'
export const OVERLAY        = 'rgba(5,8,16,0.72)'       // velo dietro le finestre
// Serie extra dei grafici (Analytics), quando ottone e acciaio non bastano.
export const CHART_TEAL     = '#4db8c8'
export const CHART_BLUE     = '#5a8cd2'
export const CHART_VIOLET   = '#c87ae8'
export const CHART_LILAC    = '#b48ee8'

// Tipografia (§3): serif solo per titoli e cifre grandi, Inter per il resto.
export const SERIF = "'Cormorant Garamond', serif"
export const SANS  = "'Inter', sans-serif"
export const NUMS  = 'tabular-nums lining-nums'

// Nomi storici, importati da molti file: puntano ai valori nuovi.
export const NAVY       = INK
export const GOLD       = BRASS
export const CLAY       = ALERT
export const GREEN      = SUCCESS
export const CLAY_TEXT  = ALERT
export const GREEN_TEXT = SUCCESS
export const WHITE      = '#ffffff'
export const BORDER     = LINE

// ─── ORDER STATUS ─────────────────────────────────────────────────
export const ORDER_STATUSES = ['PREVENTIVO', 'CONFERMATO', 'IN PRODUZIONE', 'CONSEGNA PARZIALE', 'SPEDITO', 'CONSEGNATO', 'ANNULLATO']

// ─── QUOTE LOSS REASONS ──────────────────────────────────────────
export const LOSS_REASONS = [
  'Prezzo',
  'Tempi di consegna',
  'Cliente non risponde',
  'Scelto altro fornitore',
  'Budget annullato',
  'Altro',
]

// Chip neutro con pallino colorato (§5): `dot`/`solid` è il colore del
// pallino, il testo resta CREAM. Il valore salvato resta in maiuscolo,
// l'etichetta mostrata è quella di STATUS_LABELS.
const chip = (dot) => ({ bg: RAISED, color: CREAM, border: CHIP_BORDER, solid: dot, dot })
export const STATUS_COLORS = {
  'PREVENTIVO':        chip(FAINT),
  'CONFERMATO':        chip(BRASS),
  'IN PRODUZIONE':     chip(STEEL),
  'CONSEGNA PARZIALE': chip(ALERT),
  'SPEDITO':           chip(CHART_BLUE),
  'CONSEGNATO':        chip(SUCCESS),
  'ANNULLATO':         chip(CANCELLED),
}
export const STATUS_LABELS = {
  'PREVENTIVO':        'Preventivo',
  'CONFERMATO':        'Confermato',
  'IN PRODUZIONE':     'In produzione',
  'CONSEGNA PARZIALE': 'Consegna parziale',
  'SPEDITO':           'Spedito',
  'CONSEGNATO':        'Consegnato',
  'ANNULLATO':         'Annullato',
}
export const statusLabel = (status) => STATUS_LABELS[status] || status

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
  app: { display: 'flex', minHeight: '100vh', background: INK, color: CREAM },
  // Cornice (Fase 2): sidebar sospesa, menu monocromo, contenuto centrato.
  sidebar: {
    width: 240, flexShrink: 0, boxSizing: 'border-box', margin: 12, padding: '28px 16px',
    background: SIDEBAR, border: `1px solid ${LINE}`, borderRadius: 16,
    display: 'flex', flexDirection: 'column', gap: 28,
    position: 'sticky', top: 12, alignSelf: 'flex-start', height: 'calc(100vh - 24px)',
  },
  // Sotto i 900px: solo icone
  sidebarRail: { width: 72, padding: '24px 10px', alignItems: 'center' },
  logo: { padding: '0 12px' },
  logoMark: { fontFamily: SERIF, fontSize: 24, fontWeight: 500, color: CREAM, letterSpacing: '0.32em', lineHeight: 1 },
  logoSub: { fontSize: 11, letterSpacing: '0.14em', color: NAV_LABEL, marginTop: 4, textTransform: 'uppercase' },
  navGroup: (first) => ({ fontSize: 11, letterSpacing: '0.12em', color: NAV_LABEL, padding: first ? '0 12px 8px' : '20px 12px 8px', textTransform: 'uppercase' }),
  navItem: (active, hover) => ({
    display: 'flex', alignItems: 'center', gap: 12, padding: '9px 12px', borderRadius: 8,
    fontSize: 13.5, color: active || hover ? CREAM : NAV_TEXT, cursor: 'pointer',
    background: active ? SIDEBAR_ACTIVE : hover ? SIDEBAR_HOVER : 'transparent',
    transition: 'background 0.15s, color 0.15s',
  }),
  navCount: { marginLeft: 'auto', fontSize: 12, color: CREAM, fontVariantNumeric: NUMS },
  main: { flex: 1, minWidth: 0, boxSizing: 'border-box', padding: '28px clamp(20px, 4vw, 56px) 56px' },
  content: (wide) => ({ maxWidth: wide ? 1180 : 1120, margin: '0 auto' }),
  appBar: { display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 36 },
  // Testata di pagina: etichetta maiuscola, h1 serif, azioni a destra
  pageHeader: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 32 },
  pageLabel: { fontSize: 12, letterSpacing: '0.12em', color: FAINT, textTransform: 'uppercase', fontVariantNumeric: NUMS },
  h1: { margin: '6px 0 0', fontFamily: SERIF, fontSize: 48, fontWeight: 500, lineHeight: 1.05, color: CREAM },
  pageTitle: { fontFamily: SERIF, fontSize: 48, fontWeight: 500, lineHeight: 1.05, color: CREAM, marginBottom: 6 },
  pageSub: { fontSize: 12, letterSpacing: '0.12em', color: FAINT, textTransform: 'uppercase', marginBottom: 32 },
  topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32 },
  card: { background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: '22px 26px', marginBottom: 16 },
  cardTitle: { fontSize: 12, letterSpacing: '0.12em', color: FAINT, textTransform: 'uppercase', marginBottom: 16 },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 },
  grid3: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginBottom: 16 },
  grid4: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16, marginBottom: 16 },
  // Mai più pieno arancio: l'accento resta un bordo sottile in ottone.
  statCard: (accent) => ({
    background: SURFACE,
    border: `1px solid ${accent ? 'rgba(201,168,106,0.45)' : LINE}`,
    borderRadius: 14, padding: '22px 26px',
  }),
  statLabel: { fontSize: 12, letterSpacing: '0.12em', textTransform: 'uppercase', color: FAINT, marginBottom: 10 },
  statValue: { fontFamily: SERIF, fontSize: 44, fontWeight: 500, color: CREAM, lineHeight: 1.05, fontVariantNumeric: NUMS },
  statSub: { fontSize: 12.5, color: MUTED, marginTop: 8 },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', padding: '12px 16px', fontSize: 11.5, fontWeight: 500, letterSpacing: '0.1em', textTransform: 'uppercase', color: FAINT, borderBottom: `1px solid ${LINE}` },
  td: { padding: '16px', fontSize: 14, color: CREAM, borderBottom: `1px solid ${LINE_SOFT}`, lineHeight: 1.45, fontVariantNumeric: NUMS },
  divider: { height: 1, background: LINE_SOFT, margin: '28px 0' },
  input: {
    background: SURFACE_2, border: `1px solid ${LINE}`, borderRadius: 10,
    padding: '9px 14px', minHeight: 40, color: CREAM, fontSize: 14, fontFamily: SANS,
    outline: 'none', width: '100%', colorScheme: 'dark', fontVariantNumeric: NUMS,
  },
  label: { fontSize: 13, fontWeight: 500, color: MUTED, marginBottom: 6, display: 'block' },
}

// Chip di stato (§5): bordo sottile, testo CREAM, pallino colorato. Il
// pallino è disegnato con lo sfondo, così basta lo stile e lo <span> resta
// quello di oggi.
export const chipStyle = (dot) => ({
  display: 'inline-flex', alignItems: 'center', height: 26, padding: '0 11px 0 23px', borderRadius: 13,
  fontSize: 12.5, fontWeight: 500, letterSpacing: 0, whiteSpace: 'nowrap', lineHeight: 1,
  color: CREAM, border: `1px solid ${CHIP_BORDER}`, fontFamily: SANS,
  background: `radial-gradient(circle at 13px 50%, ${dot} 0, ${dot} 3px, transparent 3.5px)`,
})

export const badgeStyle = (status) => chipStyle((STATUS_COLORS[status] || STATUS_COLORS['PREVENTIVO']).dot)


// Principale: ottone, testo INK, uno per schermata. Secondario: trasparente
// con bordo. Niente maiuscolo sui bottoni.
export const btnStyle = (primary) => ({
  minHeight: 40, padding: '0 18px', borderRadius: 10, cursor: 'pointer',
  fontFamily: SANS, fontSize: 13, fontWeight: primary ? 600 : 500,
  background: primary ? BRASS : 'transparent',
  border: primary ? `1px solid ${BRASS}` : `1px solid ${LINE_STRONG}`,
  color: primary ? INK : CREAM, transition: 'background 0.15s, border-color 0.15s',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
})

export const btnGoldStyle = btnStyle(false)
