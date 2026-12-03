"use client";

import { AlertCircle } from "lucide-react";
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { forwardRef } from "react";

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      aria-live="polite"
      className="mt-1 flex items-center gap-1.5 text-[11px] font-mono text-amber"
    >
      <AlertCircle size={12} aria-hidden="true" className="shrink-0" />
      <span>{message}</span>
    </p>
  );
}

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function FormField({
  id,
  label,
  required,
  hint,
  error,
  children,
}: FormFieldProps) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-semibold text-slate-300">
          {label}
          {required && <span className="ml-1 text-ferrari-red" aria-hidden="true">*</span>}
        </label>
        {hint && <span className="text-[10px] font-mono text-slate-500">{hint}</span>}
      </div>
      {children}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

const baseFieldCls =
  "w-full border bg-slate-900 px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none transition-colors disabled:opacity-50";

export const PitTextInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean; errorId?: string }
>(function PitTextInput({ hasError, errorId, className = "", ...props }, ref) {
  return (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      aria-describedby={hasError && errorId ? errorId : props["aria-describedby"]}
      className={`${baseFieldCls} ${
        hasError
          ? "border-amber focus:border-amber"
          : "border-slate-700 focus:border-ferrari-red"
      } ${className}`}
      {...props}
    />
  );
});

export const PitTextArea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean; errorId?: string }
>(function PitTextArea({ hasError, errorId, className = "", ...props }, ref) {
  return (
    <textarea
      ref={ref}
      aria-invalid={hasError || undefined}
      aria-describedby={hasError && errorId ? errorId : props["aria-describedby"]}
      className={`${baseFieldCls} ${
        hasError
          ? "border-amber focus:border-amber"
          : "border-slate-700 focus:border-ferrari-red"
      } ${className}`}
      {...props}
    />
  );
});

export const PitSelectInput = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & { hasError?: boolean; errorId?: string }
>(function PitSelectInput({ hasError, errorId, className = "", children, ...props }, ref) {
  return (
    <select
      ref={ref}
      aria-invalid={hasError || undefined}
      aria-describedby={hasError && errorId ? errorId : props["aria-describedby"]}
      className={`${baseFieldCls} ${
        hasError
          ? "border-amber focus:border-amber"
          : "border-slate-700 focus:border-ferrari-red"
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
});
