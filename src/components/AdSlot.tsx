import React, { useEffect, useRef } from 'react';
import type { AdLevel } from '../../packages/shared/src/pricing';

// Set these in Vercel (Project Settings > Environment Variables) once your Google AdSense account is approved.
const CLIENT = (import.meta as any).env?.VITE_ADSENSE_CLIENT as string | undefined; // e.g. ca-pub-1234567890123456
const SLOT = (import.meta as any).env?.VITE_ADSENSE_SLOT as string | undefined; // the ad unit id

let scriptLoaded = false;
function loadScript() {
  if (scriptLoaded || !CLIENT || typeof document === 'undefined') return;
  scriptLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CLIENT)}`;
  document.head.appendChild(s);
}

/** One sponsored slot. Real Google ad when AdSense is configured, otherwise a "remove ads" upgrade card (Free/Weekly only). */
export function AdSlot({ level, onUpgrade }: { level: AdLevel; onUpgrade: () => void }) {
  const ref = useRef<HTMLModElement>(null);
  useEffect(() => {
    if (level === 'none' || !CLIENT || !SLOT) return;
    loadScript();
    try {
      ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
    } catch { /* ad blockers etc. */ }
  }, [level]);

  if (level === 'none') return null;
  return (
    <div className="bg-[color:var(--color-card-surface)] border border-dashed border-[color:var(--color-border)] rounded-3xl p-3 text-center" aria-label="Advertisement">
      <div className="text-[9px] uppercase tracking-wider text-[color:var(--color-secondary-text)] mb-1">Sponsored</div>
      {CLIENT && SLOT ? (
        <ins ref={ref} className="adsbygoogle" style={{ display: 'block' }} data-ad-client={CLIENT} data-ad-slot={SLOT} data-ad-format="auto" data-full-width-responsive="true" />
      ) : (
        <button type="button" onClick={onUpgrade} className="w-full text-xs text-[color:var(--color-primary-text)]">
          <span className="font-bold text-[color:var(--color-gold-text)]">Tired of ads?</span> Go Pro Monthly to remove them all.
        </button>
      )}
    </div>
  );
}
