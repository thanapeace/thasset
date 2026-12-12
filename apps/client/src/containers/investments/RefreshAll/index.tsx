"use client";

import { useActionState } from "react";
import type { ActionState } from "@/libs/action";
import { investmentsMessages } from "@/containers/investments/messages";
import { useMessages } from "@/i18n/client";

export function RefreshAll({ action }: { action: (s: ActionState) => Promise<ActionState> }) {
  const t = useMessages(investmentsMessages).refresh;
  const [state, run, pending] = useActionState(action, {} as ActionState);
  return (
    <div className="flex flex-col items-end gap-1">
      <form action={run}><button className="btn-ghost" disabled={pending}>{pending ? t.pending : t.all}</button></form>
      {state.error ? <p className="max-w-md text-right text-xs text-neg">{state.error}</p> : null}
      {state.message ? <p className="text-xs text-pos">{state.message}</p> : null}
    </div>
  );
}
