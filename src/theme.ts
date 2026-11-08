/**
 * Arbitrage Finder - Central Theme Design System
 * "Dark Gold Glassmorphism" Specification
 */

export const THEME = {
  colors: {
    // Backgrounds
    mainBg: '#1A1A1A',
    secondaryBg: '#232325',
    cardSurface: '#2C2C2E',
    elevatedSurface: '#363639',
    border: '#3F3F42',

    // Gold Accents
    primaryGold: '#FFC107',
    pressedGold: '#E5AC00',
    goldGlow: 'rgba(245, 197, 66, 0.15)',
    goldBorder: 'rgba(245, 197, 66, 0.35)',
    goldSurface: 'rgba(245, 197, 66, 0.08)',

    // Typography
    primaryText: '#F5F7FA',
    secondaryText: '#A4ADBC',
    disabledText: '#707B8D',

    // Financial & Status Indicators
    positive: '#31C48D',
    positiveBg: 'rgba(49, 196, 141, 0.12)',
    positiveBorder: 'rgba(49, 196, 141, 0.3)',

    negative: '#F16C75',
    negativeBg: 'rgba(241, 108, 117, 0.12)',
    negativeBorder: 'rgba(241, 108, 117, 0.3)',

    warning: '#F0A83E',
    warningBg: 'rgba(240, 168, 62, 0.12)',
    warningBorder: 'rgba(240, 168, 62, 0.3)',

    info: '#63A7F5',
    infoBg: 'rgba(99, 167, 245, 0.12)',
    infoBorder: 'rgba(99, 167, 245, 0.3)',
  },

  typography: {
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    monoFamily: "'JetBrains Mono', monospace",
    sizes: {
      screenTitle: 'text-2xl sm:text-[26px] font-bold tracking-tight',
      sectionHeading: 'text-lg sm:text-xl font-semibold',
      cardTitle: 'text-[15px] sm:text-base font-medium',
      body: 'text-[14px] leading-relaxed',
      caption: 'text-xs text-[color:var(--color-secondary-text)]',
      tiny: 'text-[11px] text-[color:var(--color-secondary-text)]',
    },
  },

  radii: {
    card: 'rounded-2xl', // 16px
    inner: 'rounded-xl', // 12px
    button: 'rounded-xl', // 12px
    floatingNav: 'rounded-3xl', // 24px
    badge: 'rounded-lg', // 8px
    full: 'rounded-full',
  },

  glass: {
    nav: 'bg-[color:var(--color-secondary-bg)]/85 backdrop-blur-xl border border-[color:var(--color-border)]/80 shadow-2xl shadow-[color:var(--color-shadow-strong)]',
    card: 'bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] shadow-lg shadow-[color:var(--color-shadow-soft)]',
    interactiveCard: 'bg-[color:var(--color-card-surface)] hover:bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] hover:border-[color:var(--color-gold)]/40 transition-all duration-200',
    elevated: 'bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)]',
    tabContainer: 'bg-[color:var(--color-secondary-bg)]/90 backdrop-blur-md border border-[color:var(--color-border)]/90 p-1',
    input: 'bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] text-[color:var(--color-primary-text)] placeholder-[color:var(--color-disabled-text)] focus:border-[color:var(--color-gold)] focus:outline-none transition-colors',
    goldButton: 'bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] active:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold shadow-md shadow-[color:var(--color-gold)]/20 transition-all',
    secondaryButton: 'bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] text-[color:var(--color-primary-text)] border border-[color:var(--color-border)] transition-all',
  },
} as const;

export default THEME;
