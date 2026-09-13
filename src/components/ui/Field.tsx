'use client';

import React, { useId } from 'react';
import Icon from '@/components/ui/AppIcon';
import { cn } from '@/lib/cn';

/** Base control styling; the focus ring matches the existing `.search-input` treatment. */
export const controlClasses =
  'w-full rounded-xl border border-input bg-card px-4 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:shadow-[0_0_0_3px_rgba(181,111,74,0.12)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground aria-[invalid=true]:border-danger';

interface FieldChromeProps {
  label: string;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  containerClassName?: string;
}

function useFieldIds(idProp: string | undefined, hint?: string, error?: string) {
  const generated = useId();
  const id = idProp ?? generated;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return { id, describedBy };
}

function FieldChrome({
  id,
  label,
  hint,
  error,
  hideLabel,
  required,
  containerClassName,
  children,
}: FieldChromeProps & { id: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      <label
        htmlFor={id}
        className={cn('text-sm font-semibold text-foreground', hideLabel && 'sr-only')}
      >
        {label}
        {required && (
          <span className="text-primary" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger-foreground">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'>, FieldChromeProps {
  /** Heroicons outline name shown inside the field. */
  icon?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    hideLabel,
    containerClassName,
    icon,
    className,
    id: idProp,
    required,
    ...props
  },
  ref
) {
  const { id, describedBy } = useFieldIds(idProp, hint, error);
  return (
    <FieldChrome {...{ id, label, hint, error, hideLabel, required, containerClassName }}>
      <div className="relative">
        {icon && (
          <Icon
            name={icon}
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
        )}
        <input
          ref={ref}
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(controlClasses, 'h-12', icon && 'pl-11', className)}
          {...props}
        />
      </div>
    </FieldChrome>
  );
});

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'>, FieldChromeProps {
  placeholder?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    label,
    hint,
    error,
    hideLabel,
    containerClassName,
    placeholder,
    className,
    id: idProp,
    required,
    children,
    ...props
  },
  ref
) {
  const { id, describedBy } = useFieldIds(idProp, hint, error);
  return (
    <FieldChrome {...{ id, label, hint, error, hideLabel, required, containerClassName }}>
      <div className="relative">
        <select
          ref={ref}
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(controlClasses, 'h-12 appearance-none pr-10', className)}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {children}
        </select>
        <Icon
          name="ChevronDownIcon"
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
      </div>
    </FieldChrome>
  );
});

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>, FieldChromeProps {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, hideLabel, containerClassName, className, id: idProp, required, ...props },
  ref
) {
  const { id, describedBy } = useFieldIds(idProp, hint, error);
  return (
    <FieldChrome {...{ id, label, hint, error, hideLabel, required, containerClassName }}>
      <textarea
        ref={ref}
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(controlClasses, 'min-h-[120px] py-3 leading-relaxed', className)}
        {...props}
      />
    </FieldChrome>
  );
});
