import { ButtonHTMLAttributes } from 'react';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
}

export default function IconButton({ label, className = 'text-muted hover:bg-ink/[0.07] hover:text-ink', children, ...props }: IconButtonProps) {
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
