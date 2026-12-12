import type { Integration } from "@thasset/shared";
import { removeIntegration, saveIntegrations } from "@/app/api/settings/actions/settings.action";
import { ActionForm } from "@/components/ActionForm";
import { CopyButton } from "@/components/CopyButton";
import { SubmitButton } from "@/components/SubmitButton";
import { Field, Section } from "@/components/ui";
import { getMessages } from "@/i18n/server";
import { googleRedirectUri } from "@/libs/oauth";
import { googleLoginMessages } from "./messages";
import { Input } from "@/components/Field";

const CONSOLE_URL = "https://console.cloud.google.com/apis/credentials";

/** Admin: set up "Sign in with Google" (OAuth client id + secret, redirect URI to register). */
export async function GoogleLogin({ integrations }: { integrations: Integration[] }) {
  const [t, redirectUri] = await Promise.all([getMessages(googleLoginMessages), googleRedirectUri()]);
  const id = integrations.find((i) => i.key === "google_client_id");
  const secret = integrations.find((i) => i.key === "google_client_secret");
  const on = Boolean(id?.configured && secret?.configured);
  const removable = [id, secret].filter((i): i is Integration => Boolean(i?.configured && !i.fromEnv));
  const placeholder = (i?: Integration) => (i?.fromEnv ? t.fromEnv : i?.configured ? t.saved(i.hint ?? "") : "");

  return (
    <Section title={t.title} actions={<span className={`chip ${on ? "text-pos" : "text-ink-3"}`}>{on ? `✓ ${t.on}` : t.off}</span>}>
      <p className="mb-3 text-sm text-ink-2">{t.intro}</p>
      <ol className="list-decimal space-y-4 pl-5 text-sm">
        <li>
          {t.step1}
          <div className="mt-1.5"><a className="btn-sm" href={CONSOLE_URL} target="_blank" rel="noreferrer">{t.open} ↗</a></div>
        </li>
        <li>
          {t.step2}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <code className="select-all rounded-md border border-line bg-surface-2 px-2 py-1 font-mono text-xs">{redirectUri}</code>
            <CopyButton text={redirectUri} label={t.copy} copied={t.copied} />
          </div>
          <p className="mt-1 hint">{t.step2Note}</p>
        </li>
        <li>
          {t.step3}
          <ActionForm action={saveIntegrations} className="mt-2 space-y-3">
            <Field label={t.clientId}>
              <Input className="input font-mono" name="google_client_id" autoComplete="off" disabled={id?.fromEnv} placeholder={placeholder(id) || "1234…apps.googleusercontent.com"} />
            </Field>
            <Field label={t.clientSecret}>
              <Input className="input font-mono" name="google_client_secret" type="password" autoComplete="off" disabled={secret?.fromEnv} placeholder={placeholder(secret) || "GOCSPX-…"} />
            </Field>
            <div className="form-actions"><SubmitButton>{t.save}</SubmitButton></div>
          </ActionForm>
        </li>
      </ol>
      {removable.length ? (
        <form action={removeIntegration} className="mt-3 border-t border-line pt-3">
          {/* removing the client id is enough to turn it off */}
          <input type="hidden" name="key" value={removable[0]!.key} />
          <button className="btn-danger btn-sm">{t.turnOff}</button>
        </form>
      ) : null}
    </Section>
  );
}
