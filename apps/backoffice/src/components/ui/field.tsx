import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  /** Élément placé à droite, dans le champ (ex. bouton « afficher le mot de passe »). */
  trailing?: ReactNode;
};

/** Champ de formulaire accessible : libellé, aide et erreur reliés au champ. */
export function Field({ label, name, error, hint, className, id, trailing, ...props }: Props) {
  const inputId = id ?? name;
  const describedBy =
    [hint ? `${inputId}-hint` : null, error ? `${inputId}-error` : null]
      .filter(Boolean)
      .join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative flex flex-col">
        <input
          id={inputId}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-11 rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink placeholder:text-muted/70',
            'focus:border-brand-600 focus:outline-none focus:ring-3 focus:ring-brand-200',
            error && 'border-danger focus:border-danger focus:ring-danger-50',
            trailing ? 'pr-12' : null,
            className,
          )}
          {...props}
        />
        {trailing ? (
          <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>
        ) : null}
      </div>
      {hint && !error ? (
        <p id={`${inputId}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
