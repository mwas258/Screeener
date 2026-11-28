import React, { useState } from 'react';

/** Exchange's own icon (its site favicon), with a lettered fallback if it can't load. */
export function exchangeLogoUrl(websiteUrl?: string, size = 64): string | null {
  try {
    const host = new URL(websiteUrl || '').hostname.replace(/^www\./, '');
    return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${size}` : null;
  } catch {
    return null;
  }
}

export function ExchangeLogo({ name, websiteUrl, size = 20 }: { name: string; websiteUrl?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const src = exchangeLogoUrl(websiteUrl, size > 32 ? 128 : 64);
  if (!src || failed) {
    return (
      <span
        className="inline-flex items-center justify-center rounded-full bg-[color:var(--color-secondary-bg)] border border-[color:var(--color-border)] text-[color:var(--color-gold-text)] font-bold shrink-0"
        style={{ width: size, height: size, fontSize: Math.max(8, size * 0.45) }}
        aria-hidden
      >
        {(name || '?').slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="rounded-full bg-white shrink-0 object-contain"
      style={{ width: size, height: size }}
    />
  );
}
