"use client";

import { useActionState } from "react";
import type { ActionState } from "@/libs/action";
import { depositRatesMessages } from "@/containers/deposit-rates/messages";
import { useMessages } from "@/i18n/client";

export function RefreshBot({ action, configured, labels }: { action: (s: ActionState) => Promise<ActionState>; configured: boolean; labels?: { refresh: string; pending: string } }) {
  const t = useMessages(depositRatesMessages).bot;
  const [state, run, pending] = useActionState(action, {} as ActionState);
  return (
    <div className="flex flex-col items-end gap-1">
      <form action={run}>
        <button className="btn-ghost" disabled={pending || !configured} title={configured ? "" : t.notConfigured}>
          {pending ? labels?.pending ?? t.pending : labels?.refresh ?? t.refresh}
        </button>
      </form>
      {state.error ? <p className="max-w-md text-right text-xs text-neg">{state.error}</p> : null}
      {state.message ? <p className="text-xs text-pos">{state.message}</p> : null}
      {!configured ? <p className="hint">{t.notConfigured}</p> : null}
    </div>
  );
}
