import Link from "next/link";
import type { Me } from "@thasset/shared";
import { register } from "@/app/api/auth/actions/auth.action";
import { ActionForm } from "@/components/ActionForm";
import { GoogleButton, OrDivider } from "@/components/GoogleButton";
import { SubmitButton } from "@/components/SubmitButton";
import { Field } from "@/components/ui";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { getMessages } from "@/i18n/server";
import { api } from "@/libs/api";
import { authMessages } from "../messages";
import { Input } from "@/components/Field";

export async function RegisterContainer() {
  const [me, t] = await Promise.all([
    api.get<Me>(API.AUTH.ME, { optional: true }).catch(() => null),
    getMessages(authMessages),
  ]);
  const keepsGuestData = Boolean(me?.isGuest);
  return (
    <div className="card p-6">
      <h1 className="text-xl font-semibold">{t.createAccount}</h1>
      <p className="mt-1 text-sm text-ink-2">{keepsGuestData ? t.registerIntroGuest : t.registerIntro}</p>

      <div className="mt-5">
        <GoogleButton label={t.googleSignUp} />
      </div>
      <OrDivider label={t.orUsername} />

      <ActionForm action={register} resetOnSuccess={false} className="space-y-3">
        <Field label={t.username}>
          <Input className="input" name="username" autoComplete="username" autoCapitalize="none" minLength={3} maxLength={32} pattern="[A-Za-z0-9._\-]+" required />
          <span className="mt-1 block hint">{t.usernameRule}</span>
        </Field>
        <Field label={t.password}>
          <Input className="input" type="password" name="password" autoComplete="new-password" minLength={8} maxLength={128} required />
          <span className="mt-1 block hint">{t.passwordRule}</span>
        </Field>
        <Field label={t.confirm}><Input className="input" type="password" name="confirm" autoComplete="new-password" minLength={8} maxLength={128} required /></Field>
        <SubmitButton className="w-full">{t.register}</SubmitButton>
      </ActionForm>

      <p className="mt-5 border-t border-line pt-4 text-center text-sm">
        {t.haveAccount} <Link className="font-medium text-primary hover:underline" href={PATHS.LOGIN}>{t.login}</Link>
        {keepsGuestData ? <> · <Link className="link-muted text-sm" href={PATHS.HOME}>{t.keepGuest}</Link></> : null}
      </p>
    </div>
  );
}
