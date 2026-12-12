"use client";

import { useFormStatus } from "react-dom";
import { common } from "@/i18n";
import { useMessages } from "@/i18n/client";

function Inner({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-danger px-2 py-1 text-xs">
      {pending ? "…" : label}
    </button>
  );
}

/** Small inline delete form with a confirm() prompt. */
export function DeleteButton({ action, id, confirmText, label }: {
  action: (fd: FormData) => Promise<void>;
  id: number;
  confirmText?: string;
  label?: string;
}) {
  const t = useMessages(common);
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(confirmText ?? t.confirmDelete)) e.preventDefault(); }} className="inline">
      <input type="hidden" name="id" value={id} />
      <Inner label={label ?? t.delete} />
    </form>
  );
}
