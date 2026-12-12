import Link from "next/link";
import { login } from "@/app/api/auth/actions/auth.action";
import { ActionForm } from "@/components/ActionForm";
import { GoogleButton, OrDivider } from "@/components/GoogleButton";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { PATHS } from "@/constants/path";
import { getMessages } from "@/i18n/server";
import { authMessages } from "../messages";
import { Input } from "@/components/Field";

export async function LoginContainer({ sp, canSignUp = true }: { sp: { e?: string }; canSignUp?: boolean }) {
  const t = await getMessages(authMessages);
  const notice =
    sp.e === "expired" ? { tone: "text-warn", text: t.expired }
    : sp.e === "google" ? { tone: "text-neg", text: t.googleFailed }
    : sp.e === "google_linked" ? { tone: "text-neg", text: t.googleLinked }
    : sp.e === "google_off" ? { tone: "text-warn", text: t.googleOff }
    : null;
  return (
    <div className="card p-6">
      <h1 className="text-xl font-semibold">{t.welcome}</h1>
      {notice ? <p role="alert" className={`mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm ${notice.tone}`}>{notice.text}</p> : null}

      <div className="mt-5">
        <GoogleButton label={t.google} />
      </div>
      <OrDivider label={t.orUsername} />

      <ActionForm action={login} resetOnSuccess={false} className="space-y-3">
        <Field label={t.username}><Input className="input" name="username" autoComplete="username" autoCapitalize="none" required /></Field>
        <Field label={t.password}><Input className="input" type="password" name="password" autoComplete="current-password" required /></Field>
        <SubmitButton className="w-full">{t.login}</SubmitButton>
      </ActionForm>

      <div className="mt-5 space-y-2 border-t border-line pt-4 text-center text-sm">
        {canSignUp ? (
          <p>
            {t.noAccount} <Link className="font-medium text-primary hover:underline" href={PATHS.REGISTER}>{t.register}</Link>
          </p>
        ) : null}
        <p>
          <a className="link-muted text-sm" href={PATHS.START}>{t.guest}</a>
        </p>
      </div>
    </div>
  );
}
