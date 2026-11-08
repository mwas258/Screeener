import React from 'react';

// Standard Content Card: sufficiently opaque for high readability
export const GlassCard: React.FC<React.HTMLAttributes<HTMLDivElement> & { className?: string }> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-2xl p-4 shadow-lg shadow-[color:var(--color-shadow-soft)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

// Interactive Card with subtle gold hover highlight
export const GlassInteractiveCard: React.FC<React.HTMLAttributes<HTMLDivElement> & { className?: string }> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`bg-[color:var(--color-card-surface)] hover:bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] hover:border-[color:var(--color-gold)]/40 rounded-2xl p-4 transition-all duration-200 cursor-pointer shadow-md shadow-[color:var(--color-shadow-soft)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

// Floating Frosted Glass Panel
export const GlassPanel: React.FC<React.HTMLAttributes<HTMLDivElement> & { className?: string }> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`bg-[color:var(--color-secondary-bg)]/85 backdrop-blur-md border border-[color:var(--color-border)]/80 rounded-2xl p-4 shadow-xl shadow-[color:var(--color-shadow-soft)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

// Primary Gold Button
export const GoldButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { className?: string }> = ({
  children,
  className = '',
  disabled,
  ...props
}) => {
  return (
    <button
      disabled={disabled}
      className={`py-2.5 px-4 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] active:bg-[color:var(--color-pressed-gold)] text-[color:var(--color-on-gold)] font-bold text-xs sm:text-sm rounded-xl transition-all shadow-md shadow-[color:var(--color-gold)]/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

// Secondary Dark Glass Button
export const GlassButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { className?: string }> = ({
  children,
  className = '',
  disabled,
  ...props
}) => {
  return (
    <button
      disabled={disabled}
      className={`py-2.5 px-4 bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] text-[color:var(--color-primary-text)] font-medium text-xs sm:text-sm rounded-xl border border-[color:var(--color-border)] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

// Glass Input Field
export const GlassInput: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { className?: string }> = ({
  className = '',
  ...props
}) => {
  return (
    <input
      className={`w-full bg-[color:var(--color-elevated-surface)] border border-[color:var(--color-border)] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[color:var(--color-primary-text)] placeholder-[color:var(--color-disabled-text)] focus:border-[color:var(--color-gold)] focus:outline-none transition-colors ${className}`}
      {...props}
    />
  );
};

// Gold Status Badge
export const GoldBadge: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-bold font-mono text-[color:var(--color-gold-text)] bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/30 px-2 py-0.5 rounded-lg ${className}`}
    >
      {children}
    </span>
  );
};

// Positive Profit Badge (Green #31C48D)
export const PositiveBadge: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-bold font-mono text-[color:var(--color-positive-text)] bg-[color:var(--color-positive)]/10 border border-[color:var(--color-positive)]/30 px-2 py-0.5 rounded-lg tabular-nums ${className}`}
    >
      {children}
    </span>
  );
};

// Negative Profit Badge (Red #F16C75)
export const NegativeBadge: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-bold font-mono text-[color:var(--color-negative-text)] bg-[color:var(--color-negative)]/10 border border-[color:var(--color-negative)]/30 px-2 py-0.5 rounded-lg tabular-nums ${className}`}
    >
      {children}
    </span>
  );
};
