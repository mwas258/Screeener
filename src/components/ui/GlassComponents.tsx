import React from 'react';

// Standard Content Card: sufficiently opaque for high readability
export const GlassCard: React.FC<React.HTMLAttributes<HTMLDivElement> & { className?: string }> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`bg-[#171E2B] border border-[#2A3445] rounded-2xl p-4 shadow-lg shadow-black/20 ${className}`}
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
      className={`bg-[#171E2B] hover:bg-[#1D2635] border border-[#2A3445] hover:border-[#F5C542]/40 rounded-2xl p-4 transition-all duration-200 cursor-pointer shadow-md shadow-black/20 ${className}`}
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
      className={`bg-[#111722]/85 backdrop-blur-md border border-[#2A3445]/80 rounded-2xl p-4 shadow-xl shadow-black/30 ${className}`}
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
      className={`py-2.5 px-4 bg-[#F5C542] hover:bg-[#DDAE2E] active:bg-[#DDAE2E] text-[#0B0E14] font-bold text-xs sm:text-sm rounded-xl transition-all shadow-md shadow-[#F5C542]/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${className}`}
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
      className={`py-2.5 px-4 bg-[#1D2635] hover:bg-[#2A3445] text-[#F5F7FA] font-medium text-xs sm:text-sm rounded-xl border border-[#2A3445] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${className}`}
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
      className={`w-full bg-[#1D2635] border border-[#2A3445] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#F5F7FA] placeholder-[#707B8D] focus:border-[#F5C542] focus:outline-none transition-colors ${className}`}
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
      className={`inline-flex items-center gap-1 text-[11px] font-bold font-mono text-[#F5C542] bg-[#F5C542]/10 border border-[#F5C542]/30 px-2 py-0.5 rounded-lg ${className}`}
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
      className={`inline-flex items-center gap-1 text-[11px] font-bold font-mono text-[#31C48D] bg-[#31C48D]/10 border border-[#31C48D]/30 px-2 py-0.5 rounded-lg tabular-nums ${className}`}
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
      className={`inline-flex items-center gap-1 text-[11px] font-bold font-mono text-[#F16C75] bg-[#F16C75]/10 border border-[#F16C75]/30 px-2 py-0.5 rounded-lg tabular-nums ${className}`}
    >
      {children}
    </span>
  );
};
