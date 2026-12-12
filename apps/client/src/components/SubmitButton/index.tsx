"use client";

import { useFormStatus } from "react-dom";
import { useActionFormPending } from "@/components/ActionForm";
import { common } from "@/i18n";
import { useMessages } from "@/i18n/client";

export function SubmitButton({ children, variant = "primary", className = "" }: {
  children: React.ReactNode;
  variant?: "primary" | "ghost" | "danger";
  className?: string;
}) {
  // inside an ActionForm (onSubmit) the pending flag comes from it; plain <form action> uses useFormStatus
  const fromForm = useActionFormPending();
  const status = useFormStatus();
  const pending = fromForm ?? status.pending;
  const t = useMessages(common);
  return (
    <button type="submit" disabled={pending} className={`btn-${variant} ${className}`}>
      {pending ? t.working : children}
    </button>
  );
}
