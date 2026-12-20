import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Loader2 } from 'lucide-react';
import { t } from '../i18n/az';
import { dialogClosed, dialogOpened } from '../store/ui';
import { sound } from '../audio/sound';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'gold' | 'ghost' | 'soft' | 'danger' | 'success' | 'outline';
type Size = 'sm' | 'md' | 'lg' | 'xl';

const variants: Record<Variant, string> = {
  primary:
    'text-white bg-[linear-gradient(135deg,#8B6BFF,#6A44F5_55%,#4F2FE0)] shadow-[0_10px_30px_-10px_rgba(121,85,255,0.8),inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-110',
  gold: 'text-[#2A1A00] bg-[linear-gradient(135deg,#FFE79A,#FFCA45_50%,#F0A91C)] shadow-[0_10px_30px_-10px_rgba(255,202,69,0.8),inset_0_1px_0_rgba(255,255,255,0.6)] hover:brightness-105',
  ghost: 'text-text hover:bg-white/8',
  soft: 'text-text bg-white/7 hover:bg-white/12 border border-white/10',
  outline: 'text-text border border-white/20 hover:border-white/40 hover:bg-white/5',
  danger: 'text-white bg-[linear-gradient(135deg,#FF7590,#FF5277_55%,#E03058)] shadow-[0_10px_30px_-12px_rgba(255,82,119,0.8)] hover:brightness-110',
  success: 'text-[#03261A] bg-[linear-gradient(135deg,#6BF2C2,#20D99A_55%,#11B57E)] shadow-[0_10px_30px_-12px_rgba(32,217,154,0.8)] hover:brightness-105',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-4 text-[15px] gap-2 rounded-xl',
  lg: 'h-13 px-6 text-base gap-2.5 rounded-2xl',
  xl: 'h-16 px-8 text-lg gap-3 rounded-2xl',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
  silent?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'soft', size = 'md', icon, iconRight, loading, className, children, disabled, onClick, silent, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      onClick={(e) => {
        if (!silent) sound.play('click');
        onClick?.(e);
      }}
      className={cx(
        'relative inline-flex select-none items-center justify-center whitespace-nowrap font-display font-bold transition-[transform,filter,background-color,border-color] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: ReactNode;
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
}

export function IconButton({ label, icon, variant = 'ghost', size = 'md', className, active, onClick, ...rest }: IconButtonProps) {
  const s = size === 'sm' ? 'size-9 rounded-xl' : size === 'lg' ? 'size-14 rounded-2xl' : 'size-11 rounded-xl';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        sound.play('click');
        onClick?.(e);
      }}
      className={cx(
        'inline-flex shrink-0 items-center justify-center transition active:scale-95 disabled:pointer-events-none disabled:opacity-40',
        variants[variant],
        s,
        active && 'bg-white/15 text-gold',
        className,
      )}
      {...rest}
    >
      {icon}
    </button>
  );
}

// ───────────── Dialog ─────────────

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  dismissable?: boolean;
  icon?: ReactNode;
}

const dialogSizes = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl', full: 'max-w-[min(1400px,96vw)]' };

export function Dialog({ open, onClose, title, description, children, footer, size = 'md', dismissable = true, icon }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    dialogOpened();
    const prev = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => {
      const el = ref.current?.querySelector<HTMLElement>('[data-autofocus], input, textarea, select, button:not([data-close])');
      (el ?? ref.current)?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissable) {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && ref.current) {
        const f = Array.from(
          ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
        ).filter((x) => !x.hasAttribute('disabled') && x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey, true);
      dialogClosed();
      prev?.focus?.();
    };
  }, [open, dismissable]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-[#03061a]/75 backdrop-blur-sm" onClick={() => dismissable && onClose()} aria-hidden />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className={cx(
              'glass-strong relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl outline-none sm:rounded-3xl',
              dialogSizes[size],
            )}
          >
            <div className="flex items-start gap-3 border-b border-white/8 px-5 py-4 sm:px-6">
              {icon && <div className="mt-0.5 text-gold">{icon}</div>}
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="text-xl font-extrabold text-white">
                  {title}
                </h2>
                {description && (
                  <p id={descId} className="mt-1 text-sm text-muted">
                    {description}
                  </p>
                )}
              </div>
              {dismissable && (
                <button
                  data-close
                  type="button"
                  onClick={onClose}
                  aria-label={t.a11y.closeDialog}
                  title={t.common.close}
                  className="-mr-2 inline-flex size-10 items-center justify-center rounded-xl text-muted transition hover:bg-white/10 hover:text-white"
                >
                  <X className="size-5" />
                </button>
              )}
            </div>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/8 px-5 py-4 sm:px-6">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ───────────── Form fields ─────────────

export function Field({ label, hint, error, children, htmlFor, className }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-sm font-bold text-[#D9DEF5]">
        {label}
      </label>
      {children}
      {error ? <p className="text-sm font-semibold text-danger">{error}</p> : hint ? <p className="text-xs leading-relaxed text-muted">{hint}</p> : null}
    </div>
  );
}

const inputCls =
  'w-full rounded-xl border border-white/12 bg-[#0B1233]/80 px-3.5 text-[15px] text-white placeholder:text-faint outline-none transition focus:border-cyan/70 focus:bg-[#0B1233] focus:ring-2 focus:ring-cyan/25';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(inputCls, 'h-11', className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx(inputCls, 'min-h-24 py-2.5 leading-relaxed', className)} {...rest} />;
});

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(inputCls, 'h-11 cursor-pointer appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%23A8B2D8%27 stroke-width=%272%27%3E%3Cpath d=%27M4 6l4 4 4-4%27/%3E%3C/svg%3E")] bg-[right_0.75rem_center] bg-no-repeat pr-9', className)} {...rest}>
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={cx('flex items-start justify-between gap-4 py-1.5', disabled && 'opacity-50')}>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-[15px] font-semibold text-white">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 h-7 w-12 shrink-0 rounded-full border transition-colors',
          checked ? 'border-violet bg-violet' : 'border-white/15 bg-white/10',
        )}
      >
        <span className={cx('absolute left-0 top-0.5 size-5.5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5.5' : 'translate-x-0.5')} />
      </button>
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  label,
  size = 'md',
  vertical = false,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; icon?: ReactNode }[];
  label: string;
  size?: 'sm' | 'md';
  vertical?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx(vertical ? 'flex flex-col' : 'inline-flex flex-wrap', 'gap-1 rounded-2xl border border-white/10 bg-black/20 p-1')}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-xl font-display font-bold transition',
            size === 'sm' ? 'h-8 px-3 text-sm' : vertical ? 'min-h-10 px-4 py-2 text-left text-[15px]' : 'h-10 px-4 text-[15px]',
            value === o.value ? 'bg-white text-ink shadow' : 'text-muted hover:bg-white/8 hover:text-white',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({ value, min, max, step = 1, onChange, label, format }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label: string; format?: (v: number) => string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-bold text-[#D9DEF5]">
          {label}
        </label>
        <span className="font-display text-sm font-bold text-gold tabular-nums">{format ? format(value) : value}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-2 w-full cursor-pointer" />
    </div>
  );
}

export function NumberInput({ value, onChange, min, max, step = 1, className, ...rest }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'step'>) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <Input
      type="number"
      inputMode="numeric"
      value={text}
      min={min}
      max={max}
      step={step}
      className={cx('tabular-nums', className)}
      onChange={(e) => {
        setText(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(v)) onChange(max !== undefined ? Math.min(max, min !== undefined ? Math.max(min, v) : v) : v);
      }}
      onBlur={() => setText(String(value))}
      {...rest}
    />
  );
}

export function Badge({ children, color, className }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <span
      className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold', className)}
      style={color ? { borderColor: `${color}55`, background: `${color}1f`, color } : { borderColor: 'rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.06)', color: '#D9DEF5' }}
    >
      {children}
    </span>
  );
}

export function Panel({ children, className, as: As = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'aside' }) {
  return <As className={cx('glass rounded-3xl', className)}>{children}</As>;
}

export function SectionTitle({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold text-white sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex size-16 items-center justify-center rounded-3xl border border-white/10 bg-white/5 text-cyan">{icon}</div>
      <h3 className="text-lg font-bold text-white">{title}</h3>
      {text && <p className="max-w-md text-sm text-muted">{text}</p>}
      {action}
    </div>
  );
}

export function Spinner({ label = t.app.loading }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-muted">
      <Loader2 className="size-6 animate-spin text-cyan" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg border border-white/20 bg-white/8 px-2 font-display text-xs font-bold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.3)]">{children}</kbd>;
}
