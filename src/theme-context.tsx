import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'af-theme';

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch { /* storage blocked: fall back to system */ }
  return 'system';
}

const systemQuery = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null);
const systemTheme = (): ResolvedTheme => (systemQuery()?.matches === false ? 'light' : 'dark');

function applyTheme(theme: ResolvedTheme, animate: boolean) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add('theme-switching');
    window.setTimeout(() => root.classList.remove('theme-switching'), 250);
  }
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
}

interface ThemeValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (p: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>(readPreference);
  const [system, setSystem] = useState<ResolvedTheme>(systemTheme);
  const resolved: ResolvedTheme = preference === 'system' ? system : preference;

  // Follow the device appearance live while "System" is selected (and keep it current otherwise).
  useEffect(() => {
    const mq = systemQuery();
    if (!mq) return;
    const onChange = () => setSystem(mq.matches ? 'dark' : 'light');
    mq.addEventListener ? mq.addEventListener('change', onChange) : mq.addListener(onChange);
    return () => (mq.removeEventListener ? mq.removeEventListener('change', onChange) : mq.removeListener(onChange));
  }, []);

  // Keep other open tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setPref(readPreference());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const first = React.useRef(true);
  useEffect(() => {
    applyTheme(resolved, !first.current);
    first.current = false;
  }, [resolved]);

  const setPreference = useCallback((p: ThemePreference) => {
    setPref(p);
    try {
      localStorage.setItem(STORAGE_KEY, p);
    } catch { /* still applies for this session */ }
  }, []);

  const value = useMemo(() => ({ preference, resolved, setPreference }), [preference, resolved, setPreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

const OPTIONS: { id: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon },
  { id: 'system', label: 'System', Icon: Monitor },
];

/** Light / Dark / System selector. Arrow keys move between options (radio-group semantics). */
export function ThemeSelector() {
  const { preference, resolved, setPreference } = useTheme();
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = OPTIONS[(i + (e.key === 'ArrowRight' ? 1 : OPTIONS.length - 1)) % OPTIONS.length];
    setPreference(next.id);
    (e.currentTarget.parentElement?.querySelector(`[data-theme-option="${next.id}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div className="p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[color:var(--color-primary-text)]">Appearance</span>
        <span className="text-[10px] text-[color:var(--color-secondary-text)]">
          {preference === 'system' ? `System (${resolved})` : preference === 'light' ? 'Light' : 'Dark'}
        </span>
      </div>
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)]">
        {OPTIONS.map(({ id, label, Icon }, i) => {
          const active = preference === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              data-theme-option={id}
              tabIndex={active ? 0 : -1}
              onClick={() => setPreference(id)}
              onKeyDown={e => onKey(e, i)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-gold)] ${
                active
                  ? 'bg-[color:var(--color-gold)] text-[color:var(--color-on-gold)] shadow-sm'
                  : 'text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
