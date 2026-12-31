import { ButtonHTMLAttributes, ReactNode } from 'react';
import { Radio, RadioGroup, Switch } from '@headlessui/react';
import { BackIcon } from './icons';
import { t } from '../i18n';

export const isMac = navigator.userAgent.includes('Mac');

const MAC_KEYS: Record<string, string> = { CommandOrControl: '⌘', Alt: '⌥', Shift: '⇧', Period: '.' };
const PC_KEYS: Record<string, string> = { CommandOrControl: 'Ctrl', Period: '.' };

// Tauri lists Command first; macOS always writes it last, next to the key
export function shortcutKeys(shortcut: string): string[] {
  const parts = shortcut.split('+');
  if (!isMac) return parts.map((k) => PC_KEYS[k] ?? k);
  const order = ['Alt', 'Shift', 'CommandOrControl'];
  return parts.sort((a, b) => (order.indexOf(a) + 9) % 9 - (order.indexOf(b) + 9) % 9).map((k) => MAC_KEYS[k] ?? k);
}

export function Shortcut({ value, className = 'bg-well text-ink' }: { value: string; className?: string }) {
  return (
    <span dir="ltr" className="inline-flex gap-[3px] align-[1px]">
      {shortcutKeys(value).map((key) => (
        <kbd key={key} className={`min-w-[20px] rounded-[5px] px-1.5 text-center font-sans text-label font-medium leading-5 ${className}`}>
          {key}
        </kbd>
      ))}
    </span>
  );
}

export function ViewHeader({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  return (
    <header className="flex h-12 flex-none items-center gap-1 px-2.5">
      <IconButton label={t('common.back')} onClick={onBack}>
        <BackIcon size={16} className="rtl:-scale-x-100" />
      </IconButton>
      <h1 className="flex-1 truncate text-title font-semibold">{title}</h1>
      {children}
    </header>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
}

export function IconButton({ label, className = 'text-muted hover:bg-ink/[0.07] hover:text-ink', children, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid h-7 w-7 flex-none place-items-center rounded-md transition-colors ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'quiet' };

export function Button({ variant = 'quiet', className = '', ...props }: ButtonProps) {
  const look = variant === 'primary' ? 'bg-ink text-ground hover:bg-ink/85' : 'bg-ink/[0.07] text-ink hover:bg-ink/[0.12]';
  return (
    <button
      type="button"
      className={`flex-none rounded-lg px-3 py-1.5 text-label font-semibold transition-colors disabled:opacity-45 ${look} ${className}`}
      {...props}
    />
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 px-1 text-label font-semibold text-muted">{title}</h2>
      <div className="divide-y divide-line rounded-xl bg-card">{children}</div>
    </section>
  );
}

interface RowProps {
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}

export function Row({ title, hint, children }: RowProps) {
  return (
    <div className="flex min-h-[44px] items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium">{title}</p>
        {hint && <p className="text-label text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <Switch
      checked={checked}
      onChange={onChange}
      aria-label={label}
      className="group relative h-[22px] w-[38px] flex-none rounded-full bg-muted/45 transition-colors data-[checked]:bg-ink"
    >
      <span className="absolute start-0.5 top-0.5 h-[18px] w-[18px] rounded-full bg-card shadow-sm transition-transform group-data-[checked]:translate-x-4 rtl:group-data-[checked]:-translate-x-4" />
    </Switch>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}

export function Segmented<T extends string>({ label, value, options, onChange, disabled }: SegmentedProps<T>) {
  return (
    <RadioGroup
      value={value}
      onChange={onChange}
      disabled={disabled}
      aria-label={label}
      className="flex rounded-[10px] bg-well p-[3px] data-[disabled]:opacity-50"
    >
      {options.map((option) => (
        <Radio
          key={option.value}
          value={option.value}
          className="flex-1 cursor-default rounded-[7px] py-1.5 text-center text-label font-medium text-muted transition-colors hover:text-ink data-[checked]:bg-card data-[checked]:font-semibold data-[checked]:text-ink data-[checked]:shadow-sm"
        >
          {option.label}
        </Radio>
      ))}
    </RadioGroup>
  );
}

export function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-amber/20 px-3 py-2.5 text-label">
      <p className="min-w-0 flex-1">{children}</p>
      {action}
    </div>
  );
}

export function ErrorText({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-danger/10 px-3 py-2.5 text-label">
      <p role="alert" className="min-w-0 flex-1 text-danger [overflow-wrap:anywhere]">{children}</p>
      {action}
    </div>
  );
}
