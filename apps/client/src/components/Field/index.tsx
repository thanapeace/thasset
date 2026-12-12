"use client";

import { useFormContext, type FieldError, type RegisterOptions } from "react-hook-form";
import { common } from "@/i18n";
import { useMessages } from "@/i18n/client";

type Rules = Omit<RegisterOptions, "setValueAs" | "valueAsNumber" | "valueAsDate" | "disabled">;
type Validation = { rules?: Rules };

/** Validation rules taken from the element's native attributes (required, min, max, …) plus `rules`. */
function useRules(p: {
  required?: boolean; min?: number | string; max?: number | string; minLength?: number; maxLength?: number;
  pattern?: string; type?: string; rules?: Rules;
}): Rules {
  const v = useMessages(common).v;
  const r: Rules = {};
  if (p.required) r.required = v.required;
  if (p.min !== undefined && p.min !== "") r.min = { value: Number(p.min), message: v.min(String(p.min)) };
  if (p.max !== undefined && p.max !== "") r.max = { value: Number(p.max), message: v.max(String(p.max)) };
  if (p.minLength) r.minLength = { value: p.minLength, message: v.minLength(p.minLength) };
  if (p.maxLength) r.maxLength = { value: p.maxLength, message: v.maxLength(p.maxLength) };
  if (p.pattern) r.pattern = { value: new RegExp(`^(?:${p.pattern})$`), message: v.pattern };
  else if (p.type === "email") r.pattern = { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: v.email };
  return { ...r, ...p.rules };
}

function errorOf(errors: Record<string, unknown>, name: string) {
  return errors[name] as FieldError | undefined;
}

function FieldError({ error }: { error?: FieldError }) {
  return error?.message ? <span role="alert" className="mt-1 block text-xs text-neg">{error.message}</span> : null;
}

/**
 * The element's own props plus react-hook-form's register(): change/blur handlers are chained,
 * so owners can still listen. Outside a form provider it is a plain element.
 */
function useField<E extends HTMLElement>(props: {
  name?: string; onChange?: React.ChangeEventHandler<E>; onBlur?: React.FocusEventHandler<E>;
  required?: boolean; min?: number | string; max?: number | string; minLength?: number; maxLength?: number;
  pattern?: string; type?: string; disabled?: boolean; rules?: Rules;
}) {
  const ctx = useFormContext();
  const rules = useRules(props);
  if (!ctx || !props.name) return { reg: null, error: undefined };
  const reg = ctx.register(props.name, { ...rules, disabled: props.disabled });
  return {
    reg: {
      name: reg.name,
      ref: reg.ref,
      onChange: (e: React.ChangeEvent<E>) => { void reg.onChange(e); props.onChange?.(e); },
      onBlur: (e: React.FocusEvent<E>) => { void reg.onBlur(e); props.onBlur?.(e); },
    },
    error: errorOf(ctx.formState.errors, props.name),
  };
}

export function Input({ rules, ...props }: React.ComponentProps<"input"> & Validation) {
  const { reg, error } = useField<HTMLInputElement>({ ...props, rules, min: props.min as string, max: props.max as string });
  return (
    <>
      <input {...props} {...reg} aria-invalid={error ? true : props["aria-invalid"]} />
      <FieldError error={error} />
    </>
  );
}

export function Select({ rules, ...props }: React.ComponentProps<"select"> & Validation) {
  const { reg, error } = useField<HTMLSelectElement>({ ...props, rules });
  return (
    <>
      <select {...props} {...reg} aria-invalid={error ? true : props["aria-invalid"]} />
      <FieldError error={error} />
    </>
  );
}

export function Textarea({ rules, ...props }: React.ComponentProps<"textarea"> & Validation) {
  const { reg, error } = useField<HTMLTextAreaElement>({ ...props, rules });
  return (
    <>
      <textarea {...props} {...reg} aria-invalid={error ? true : props["aria-invalid"]} />
      <FieldError error={error} />
    </>
  );
}
