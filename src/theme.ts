/**
 * Arbitrage Finder Pro - Central Theme Design System
 * "Dark Gold Glassmorphism" Specification
 */

export const THEME = {
  colors: {
    // Backgrounds
    mainBg: '#0B0E14',
    secondaryBg: '#111722',
    cardSurface: '#171E2B',
    elevatedSurface: '#1D2635',
    border: '#2A3445',

    // Gold Accents
    primaryGold: '#F5C542',
    pressedGold: '#DDAE2E',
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
      caption: 'text-xs text-[#A4ADBC]',
      tiny: 'text-[11px] text-[#A4ADBC]',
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
    nav: 'bg-[#111722]/85 backdrop-blur-xl border border-[#2A3445]/80 shadow-2xl shadow-black/60',
    card: 'bg-[#171E2B] border border-[#2A3445] shadow-lg shadow-black/20',
    interactiveCard: 'bg-[#171E2B] hover:bg-[#1D2635] border border-[#2A3445] hover:border-[#F5C542]/40 transition-all duration-200',
    elevated: 'bg-[#1D2635] border border-[#2A3445]',
    tabContainer: 'bg-[#111722]/90 backdrop-blur-md border border-[#2A3445]/90 p-1',
    input: 'bg-[#1D2635] border border-[#2A3445] text-[#F5F7FA] placeholder-[#707B8D] focus:border-[#F5C542] focus:outline-none transition-colors',
    goldButton: 'bg-[#F5C542] hover:bg-[#DDAE2E] active:bg-[#DDAE2E] text-[#0B0E14] font-bold shadow-md shadow-[#F5C542]/20 transition-all',
    secondaryButton: 'bg-[#1D2635] hover:bg-[#2A3445] text-[#F5F7FA] border border-[#2A3445] transition-all',
  },
} as const;

export default THEME;
