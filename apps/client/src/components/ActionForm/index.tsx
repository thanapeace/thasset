"use client";

import { createContext, Fragment, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { FormProvider, useForm, type FieldValues, type UseFormReturn } from "react-hook-form";
import { useModal } from "@/components/Modal";
import { useToast } from "@/components/Toast";
import type { ActionState } from "@/libs/action";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** true while the surrounding ActionForm is saving (SubmitButton reads it). */
const PendingContext = createContext<boolean | null>(null);
export const useActionFormPending = () => useContext(PendingContext);

/**
 * <form> bound to a server action and run by react-hook-form: fields from `@/components/Field`
 * register themselves, are validated client-side on submit (then as you fix them), and the form
 * posts FormData built from the DOM, so hidden inputs, files and server actions work unchanged.
 * Shows the server's error/success line and clears itself on success.
 *
 * Pass `form` (from useForm) when the owner needs watch / setValue; otherwise one is made here.
 * Clearing on success remounts the fields (so their defaultValue comes back) and resets the form.
 */
export function ActionForm<T extends FieldValues = FieldValues>({
  action, children, className, form, defaultValues, keep, resetOnSuccess = true, onSuccess, "data-testid": testId,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  form?: UseFormReturn<T>;
  defaultValues?: T;
  /** values that survive the reset after a save (e.g. the chosen transaction kind) */
  keep?: string[];
  resetOnSuccess?: boolean;
  /** called after a successful save (reset controlled state here) */
  onSuccess?: () => void;
  "data-testid"?: string;
}) {
  const own = useForm<T>({ mode: "onSubmit", reValidateMode: "onChange", defaultValues: defaultValues as never });
  const methods = form ?? own;
  const [state, formAction, pending] = useActionState(action, {} as ActionState);
  const [round, setRound] = useState(0);
  const ref = useRef<HTMLFormElement>(null);
  const last = useRef(state);
  const toast = useToast();
  const modal = useModal();
  useEffect(() => {
    if (state === last.current) return;
    last.current = state;
    if (state.ok) {
      if (state.message) toast(state.message);
      onSuccess?.();
      // saved inside a modal (an edit): close it
      modal?.close();
      if (resetOnSuccess) {
        const kept = Object.fromEntries((keep ?? []).map((k) => [k, methods.getValues(k as never)]));
        methods.reset({ ...methods.formState.defaultValues, ...kept } as never, { keepDefaultValues: true });
        setRound((n) => n + 1);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, resetOnSuccess, onSuccess, methods]);
  const submit = methods.handleSubmit(() => {
    if (!ref.current) return;
    const fd = new FormData(ref.current);
    startTransition(() => formAction(fd));
  });
  return (
    <FormProvider {...methods}>
      <form ref={ref} onSubmit={submit} noValidate className={className} data-testid={testId}>
        <PendingContext.Provider value={pending}>
          <Fragment key={round}>{children}</Fragment>
        </PendingContext.Provider>
        {state.error ? <p role="alert" className="col-span-full mt-2 text-sm text-neg">{state.error}</p> : null}
      </form>
    </FormProvider>
  );
}

/**
 * Small inline form for a server action that returns nothing (e.g. set a price): react-hook-form
 * validates the fields, then the action gets the form's FormData. Pending state reaches SubmitButton.
 */
export function QuickForm({ action, children, className }: {
  action: (fd: FormData) => Promise<unknown>;
  children: React.ReactNode;
  className?: string;
}) {
  const methods = useForm({ mode: "onSubmit", reValidateMode: "onChange" });
  const ref = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const submit = methods.handleSubmit(async () => {
    if (!ref.current) return;
    setPending(true);
    try { await action(new FormData(ref.current)); } finally { setPending(false); }
  });
  return (
    <FormProvider {...methods}>
      <form ref={ref} noValidate onSubmit={submit} className={className}>
        <PendingContext.Provider value={pending}>{children}</PendingContext.Provider>
      </form>
    </FormProvider>
  );
}
