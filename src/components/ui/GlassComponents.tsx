import React from 'react';

// Standard Content Card: sufficiently opaque for high readability
export const GlassCard: React.FC<React.HTMLAttributes<HTMLDivElement> & { className?: string }> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`bg-[#2C2C2E] border border-[#3F3F42] rounded-2xl p-4 shadow-lg shadow-black/20 ${className}`}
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
      className={`bg-[#2C2C2E] hover:bg-[#363639] border border-[#3F3F42] hover:border-[#FFC107]/40 rounded-2xl p-4 transition-all duration-200 cursor-pointer shadow-md shadow-black/20 ${className}`}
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
      className={`bg-[#232325]/85 backdrop-blur-md border border-[#3F3F42]/80 rounded-2xl p-4 shadow-xl shadow-black/30 ${className}`}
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
      className={`py-2.5 px-4 bg-[#FFC107] hover:bg-[#E5AC00] active:bg-[#E5AC00] text-[#1A1A1A] font-bold text-xs sm:text-sm rounded-xl transition-all shadow-md shadow-[#FFC107]/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${className}`}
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
      className={`py-2.5 px-4 bg-[#363639] hover:bg-[#3F3F42] text-[#F5F7FA] font-medium text-xs sm:text-sm rounded-xl border border-[#3F3F42] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${className}`}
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
      className={`w-full bg-[#363639] border border-[#3F3F42] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#F5F7FA] placeholder-[#707B8D] focus:border-[#FFC107] focus:outline-none transition-colors ${className}`}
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
      className={`inline-flex items-center gap-1 text-[11px] font-bold font-mono text-[#FFC107] bg-[#FFC107]/10 border border-[#FFC107]/30 px-2 py-0.5 rounded-lg ${className}`}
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
