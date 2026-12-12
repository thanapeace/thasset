"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { FormProvider, useForm } from "react-hook-form";

/**
 * GET filter form run by react-hook-form: fields from `@/components/Field` register themselves;
 * on submit the non-empty values become the URL query of `action` (default: this page) and the
 * page updates in place without jumping to the top.
 */
export function FilterForm({ action, children, className }: { action?: string; children: React.ReactNode; className?: string }) {
  const methods = useForm({ mode: "onSubmit" });
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const submit = methods.handleSubmit(() => {
    if (!ref.current) return;
    const q = new URLSearchParams();
    for (const [k, v] of new FormData(ref.current)) if (typeof v === "string" && v.trim() !== "") q.append(k, v.trim());
    const base = action ?? window.location.pathname;
    start(() => router.push(q.size ? `${base}?${q}` : base, { scroll: false }));
  });
  return (
    <FormProvider {...methods}>
      <form ref={ref} role="search" noValidate onSubmit={submit} className={className} aria-busy={pending}>{children}</form>
    </FormProvider>
  );
}
