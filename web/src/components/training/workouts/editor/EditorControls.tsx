import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface UnitInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Right-aligned muted unit, e.g. "kg". */
  unit?: string;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  inputMode?: 'numeric' | 'decimal' | 'text';
  /** Caps what can be typed. */
  maxLength?: number;
  className?: string;
}

/** A compact numeric input with an optional unit inside its right edge. An empty value shows a dash. */
export function UnitInput({
  label,
  value,
  onChange,
  unit,
  placeholder = '—',
  invalid = false,
  disabled = false,
  inputMode = 'numeric',
  maxLength,
  className,
}: UnitInputProps) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <Input
        value={value}
        aria-label={label}
        aria-invalid={invalid}
        disabled={disabled}
        inputMode={inputMode}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={cn('h-8 w-full text-body font-semibold', unit && 'pr-8')}
      />
      {unit && (
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-meta font-normal text-muted-foreground">
          {unit}
        </span>
      )}
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
  className?: string;
}

/** A compact native select with a chevron, the look of the boards' measure and set-type pills. */
export function SelectField({ label, value, onChange, options, disabled = false, className }: SelectFieldProps) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="flex h-8 w-full min-w-0 appearance-none rounded-field border border-input bg-background py-1 pr-7 pl-2.5 text-body text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
    </div>
  );
}

interface CardProps {
  title: string;
  meta?: string;
  children: ReactNode;
  className?: string;
}

/** A content card of the editor's main area: a heading with a right-aligned meta line. */
export function EditorCard({ title, meta, children, className }: CardProps) {
  return (
    <section className={cn('flex flex-col gap-2.5 rounded-card border border-line bg-card px-4.5 py-3.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-copy font-bold text-ink">{title}</h2>
        {meta && <span className="text-body text-muted-foreground">{meta}</span>}
      </div>
      {children}
    </section>
  );
}
