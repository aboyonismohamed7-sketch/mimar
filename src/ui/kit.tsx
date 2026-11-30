import { useEffect, useState, type ReactNode } from 'react';

const ICONS: Record<string, string> = {
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
  sparkle: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  layers: 'M12 3 2 8l10 5 10-5-10-5zM2 13l10 5 10-5M2 18l10 5 10-5',
  zoomIn: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4-4M11 8v6M8 11h6',
  zoomOut: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4-4M8 11h6',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  door: 'M6 21V3h10v18M6 21h14M13 12h.01',
  window: 'M4 4h16v16H4zM12 4v16M4 12h16',
  plan: 'M3 3h18v18H3zM3 12h9V3M12 12v9M16 12h5',
  cube: 'M12 2 3 7v10l9 5 9-5V7l-9-5zM3 7l9 5 9-5M12 12v10',
  calc: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
  palette: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-1.5 2-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5zM7.5 11h.01M10 7h.01M15 7h.01',
  chat: 'M4 5h16v11H8l-4 4V5z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  back: 'M15 18l-6-6 6-6',
  send: 'M5 12h14M13 6l6 6-6 6',
  clip: 'M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  download: 'M12 4v12m0 0-4-4m4 4 4-4M4 20h16',
  printer: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
  check: 'M5 12l5 5 9-10',
  close: 'M6 6l12 12M18 6 6 18',
  home: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="flex-none">
      <path d={ICONS[name] ?? ''} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Btn({ children, onClick, icon, primary, danger, active, busy, label, className = '', type = 'button', disabled }: {
  children?: ReactNode; onClick?: () => void; icon?: string; primary?: boolean; danger?: boolean; active?: boolean; busy?: boolean; label?: string; className?: string; type?: 'button' | 'submit'; disabled?: boolean;
}) {
  const base = 'inline-flex min-h-11 flex-none items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition-all active:scale-[.97] disabled:opacity-50';
  const look = primary
    ? 'bg-gradient-to-b from-[#ffcf7a] to-[#f0a63a] text-[#1b1206] shadow-[0_8px_24px_-10px_rgba(240,166,58,.8)]'
    : danger
      ? 'border border-[#ff6b6b]/40 text-[#ff8a8a] hover:bg-[#ff6b6b]/10'
      : active
        ? 'border border-[#f0a63a]/60 bg-[#f0a63a]/15 text-[#ffcf7a]'
        : 'border border-white/10 bg-white/[0.04] text-soft hover:bg-white/[0.08]';
  return (
    <button type={type} onClick={onClick} aria-label={!children ? label : undefined} disabled={disabled || busy} className={`${base} ${look} ${!children ? 'w-11 px-0' : ''} ${className}`}>
      {busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      {label && <span className="text-xs text-muted">{label}</span>}
      {children}
    </label>
  );
}

/** Number input that lets you type freely and commits valid numbers. */
export function NumberInput({ value, onChange, step = 0.1, small }: { value: number; onChange: (v: number) => void; step?: number; small?: boolean }) {
  const [txt, setTxt] = useState(String(+value.toFixed(3)));
  useEffect(() => setTxt(String(+value.toFixed(3))), [value]);
  return (
    <input
      className={`input num ${small ? 'w-20' : ''}`}
      inputMode="decimal"
      type="number"
      step={step}
      value={txt}
      dir="ltr"
      onChange={(e) => {
        setTxt(e.target.value);
        const v = parseFloat(e.target.value);
        if (Number.isFinite(v)) onChange(v);
      }}
    />
  );
}

/** Bottom sheet on phones, side panel on wide screens. */
export function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="max-h-[48vh] overflow-y-auto border-t border-white/10 bg-[#0d1118]/95 px-4 pt-3 pb-5 backdrop-blur-xl lg:max-h-none lg:w-[400px] lg:flex-none lg:border-t-0 lg:border-s lg:pt-5" data-lenis-prevent>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="truncate text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="close" className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-white/5"><Icon name="close" /></button>
      </div>
      {children}
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${o.id === value ? 'bg-white text-[#0b0f16]' : 'text-muted hover:text-text'}`}>{o.label}</button>
      ))}
    </div>
  );
}
