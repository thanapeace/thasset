import type { AuthProviders, Category, DataSource, EdgarContact, Institution, Integration, IntegrationKey, JobRun, Me } from "@thasset/shared";
import { canSignUp, isDemoUser } from "@/libs/mode";
import { ActionForm } from "@/components/ActionForm";
import { DeleteButton } from "@/components/DeleteButton";
import { SubmitButton } from "@/components/SubmitButton";
import { BankDot, Field, PageHeader, Section } from "@/components/ui";
import { addCategory, deleteInstitution, importBackup, removeIntegration, saveEdgarContact, saveIntegrations, testEdgar, toggleCategory } from "@/app/api/settings/actions/settings.action";
import { changePassword, deleteAccount } from "@/app/api/auth/actions/auth.action";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { GoogleLogin } from "@/containers/settings/GoogleLogin";
import { PriceSheet } from "@/containers/settings/PriceSheet";
import { API } from "@/constants/api";
import { PATHS } from "@/constants/path";
import { api } from "@/libs/api";
import { CategoryIcon } from "@/components/CategoryIcon";
import { authMessages } from "@/containers/auth/messages";
import { common, intlTag } from "@/i18n";
import { getLocale, getMessages } from "@/i18n/server";
import { settingsMessages } from "../messages";
import { Input, Select } from "@/components/Field";

/** Where to get each key (the label and help text are in messages). */
const INTEGRATION_HREF: Record<IntegrationKey, string> = {
  sec: "https://api-portal.sec.or.th",
  sec_secondary: "https://api-portal.sec.or.th",
  bot: "https://portal.api.bot.or.th",
  google_client_id: "https://console.cloud.google.com/apis/credentials",
  google_client_secret: "https://console.cloud.google.com/apis/credentials",
};

export async function SettingsContainer() {
  const locale = await getLocale();
  const t = await getMessages(settingsMessages);
  const cm = await getMessages(common);
  const deleteWord = (await getMessages(authMessages)).deleteWord;
  const { googleClientId } = await api.get<AuthProviders>(API.AUTH.PROVIDERS, { public: true }).catch(() => ({ googleClientId: null }));
  const googleReady = Boolean(googleClientId);
  const KIND = t.institutions.kinds;
  const me = await api.get<Me>(API.AUTH.ME);
  // guests: their account + Google Sheets prices · registered users: also categories ·
  // the admin: also the server-wide sections (data sources, keys, Google sign-in, job history, banks)
  const admin = me.isAdmin;
  const member = !me.isGuest;
  // the shared demo account: no password change, Google link or delete (the API refuses them too)
  const demo = isDemoUser(me.username);
  const none = <T,>() => Promise.resolve([] as T[]);
  const [inst, cats, runs, sources, integrations, edgar] = await Promise.all([
    admin ? api.get<Institution[]>(API.INSTITUTIONS.ROOT) : none<Institution>(),
    member ? api.get<Category[]>(API.CATEGORIES.LIST(true)) : none<Category>(),
    admin ? api.get<JobRun[]>(API.SETTINGS.JOB_RUNS(15)) : none<JobRun>(),
    admin ? api.get<DataSource[]>(API.SETTINGS.SOURCES) : none<DataSource>(),
    admin ? api.get<Integration[]>(API.SETTINGS.INTEGRATIONS) : none<Integration>(),
    admin ? api.get<EdgarContact>(API.SETTINGS.EDGAR_CONTACT) : null,
  ]);
  /** only institutions with data (rates, or the user's accounts / cards) */
  const banks = inst.filter((i) => i.hasData);
  /** SEC / BOT keys; the Google sign-in keys have their own section */
  const dataKeys = integrations.filter((i) => !i.key.startsWith("google_"));

  return (
    <>
      <PageHeader title={t.title} actions={<a className="btn-ghost" href={PATHS.EXPORT}>{t.backupDownload}</a>} />
      <div className={`grid-fluid-2 ${admin ? "" : "items-start"}`}>
        <Section title={t.user.title}>
          {me.isGuest ? (
            <div className="space-y-3 text-sm">
              <p>{t.user.guestNote}</p>
              {!canSignUp() ? null : <Link className="btn-primary" href={PATHS.REGISTER}>{t.user.register}</Link>}
            </div>
          ) : (
            <>
              <dl className="mb-4 space-y-1 text-sm">
                {me.username ? <div>{t.user.username} <span className="font-medium">{me.username}</span>{me.isAdmin ? <span className="chip ml-2">{t.user.admin}</span> : null}</div> : null}
                {me.email ? <div>{t.user.email} <span className="font-medium">{me.email}</span>{!me.username && me.isAdmin ? <span className="chip ml-2">{t.user.admin}</span> : null}</div> : null}
                {me.google ? <div className="text-pos">✓ {t.user.googleLinked}</div> : null}
              </dl>
              {demo ? <p className="text-sm text-ink-2">{t.user.demoNote}</p> : null}
              {!demo && !me.google && googleReady ? (
                <div className="mb-4">
                  <GoogleButton label={t.user.linkGoogle} />
                  <p className="mt-1 hint">{t.user.linkGoogleHint}</p>
                </div>
              ) : null}
              {demo ? null : <>
              {me.hasPassword ? null : <p className="mb-2 text-sm font-medium">{t.user.setPassword}<span className="block hint font-normal">{t.user.setPasswordHint}</span></p>}
              <ActionForm action={changePassword} className="space-y-3">
                {me.hasPassword ? <Field label={t.user.current}><Input className="input" type="password" name="current" autoComplete="current-password" required /></Field> : null}
                <Field label={t.user.newPassword}><Input className="input" type="password" name="password" autoComplete="new-password" minLength={8} maxLength={128} required /></Field>
                <Field label={t.user.confirmNew}><Input className="input" type="password" name="confirm" autoComplete="new-password" minLength={8} maxLength={128} required /></Field>
                <div className="form-actions"><SubmitButton>{t.user.change}</SubmitButton></div>
              </ActionForm>
              </>}
            </>
          )}
          {demo ? null : <details className="mt-4 border-t border-line pt-3">
            <summary className="text-sm text-neg">{t.user.deleteTitle}</summary>
            <ActionForm action={deleteAccount} resetOnSuccess={false} className="mt-3 space-y-3">
              <p className="text-sm text-ink-2">{t.user.deleteNote}</p>
              {!me.hasPassword ? null : <Field label={t.user.password}><Input className="input" type="password" name="password" autoComplete="current-password" required /></Field>}
              <Field label={t.user.typeWord(deleteWord)}><Input className="input" name="confirm" autoComplete="off" placeholder={deleteWord} required /></Field>
              <div className="form-actions"><SubmitButton variant="danger">{t.user.deleteForever}</SubmitButton></div>
            </ActionForm>
          </details>}
        </Section>

        {demo ? null : (
          <Section title={t.backup.title}>
            <p className="text-sm text-ink-2">{t.backup.note}</p>
            <a className="btn-ghost mt-3" href={PATHS.EXPORT}>{t.backup.download}</a>
            <ActionForm action={importBackup} className="mt-4 space-y-3 border-t border-line pt-4" data-testid="import-form">
              <Field label={t.backup.file}><Input className="input" type="file" name="file" accept=".json,application/json" required /></Field>
              <label className="flex items-start gap-2 text-sm">
                <Input type="checkbox" name="confirm" required />
                <span>{t.backup.replace}<span className="block hint">{t.backup.replaceHint}</span></span>
              </label>
              <div className="form-actions"><SubmitButton variant="danger">{t.backup.submit}</SubmitButton></div>
            </ActionForm>
          </Section>
        )}

        {admin ? <>
        <Section title={t.sources.title}>
          <ul className="space-y-2 text-sm">
            {sources.map((s) => (
              <li key={s.key} className="flex justify-between gap-3"><span>{s.name}<span className="block hint">{s.note}</span></span><span className={s.ok ? "text-pos" : "text-ink-3"}>{s.ok ? t.sources.ready : t.sources.notSet}</span></li>
            ))}
          </ul>
          <p className="mt-3 hint">{t.sources.auto}</p>
        </Section>
        </> : null}
        {me.isAdmin ? <Section title={t.integrations.title}>
          <ActionForm action={saveIntegrations} className="space-y-3">
            {dataKeys.map((i) => (
              <Field key={i.key} label={t.integrations.keys[i.key].label}>
                <Input
                  className="input font-mono"
                  name={i.key}
                  type="password"
                  autoComplete="off"
                  disabled={i.fromEnv}
                  placeholder={i.fromEnv ? t.integrations.fromEnv : i.configured ? t.integrations.saved(i.hint ?? "") : t.integrations.paste}
                />
                <span className="mt-1 block hint">
                  <a className="underline hover:text-ink" href={INTEGRATION_HREF[i.key]} target="_blank" rel="noreferrer">{t.integrations.keys[i.key].help}</a>
                </span>
              </Field>
            ))}
            <div className="form-actions"><SubmitButton>{t.integrations.save}</SubmitButton></div>
          </ActionForm>
          {dataKeys.some((i) => i.configured && !i.fromEnv) ? (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
              {dataKeys.filter((i) => i.configured && !i.fromEnv).map((i) => (
                <form key={i.key} action={removeIntegration}>
                  <input type="hidden" name="key" value={i.key} />
                  <button className="btn-sm">{t.integrations.keys[i.key].remove}</button>
                </form>
              ))}
            </div>
          ) : null}
        </Section> : null}

        {edgar ? <Section title={t.edgar.title}>
          <ActionForm action={saveEdgarContact} resetOnSuccess={false} className="space-y-3" data-testid="edgar-form">
            <Field label={t.edgar.label}>
              <Input className="input" name="contact" maxLength={200} autoComplete="off" disabled={edgar.fromEnv}
                defaultValue={edgar.fromEnv ? "" : edgar.contact ?? ""} placeholder={edgar.fromEnv ? t.integrations.fromEnv : cm.eg("Jane Doe jane@example.com")} />
              <span className="mt-1 block hint">{t.edgar.note}</span>
            </Field>
            {edgar.fromEnv ? null : <div className="form-actions"><SubmitButton>{t.edgar.save}</SubmitButton></div>}
          </ActionForm>
          {edgar.contact ? (
            <ActionForm action={testEdgar} className="mt-3 border-t border-line pt-3" data-testid="edgar-test">
              <p className="mb-2 hint">{t.edgar.testNote}</p>
              <SubmitButton variant="ghost">{t.edgar.test}</SubmitButton>
            </ActionForm>
          ) : null}
        </Section> : null}

        {me.isAdmin ? <GoogleLogin integrations={integrations} /> : null}

        <PriceSheet wide={admin} />

        {admin ? <>
        <Section title={t.jobs.title}>
          {runs.length === 0 ? <p className="text-sm text-ink-3">{cm.none}</p> : (
            <ul className="space-y-1.5 text-xs">
              {runs.map((r) => (
                <li key={r.id} className="flex justify-between gap-3">
                  <span className={r.ok ? "" : "text-neg"}>{r.job} · {r.message}</span>
                  <span className="shrink-0 text-ink-3">{new Date(r.ranAt).toLocaleString(intlTag(locale), { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Bangkok" })}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        </> : null}

        {admin ? <Section title={t.institutions.title(banks.length)}>
          <ul className="max-h-80 divide-y divide-line overflow-auto text-sm">
            {banks.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 py-1.5">
                <span><BankDot color={i.color} name={i.nameTh} /> <span className="hint">{i.code} · {KIND[i.kind]}</span></span>
                {i.userId === me.id || me.isAdmin ? <DeleteButton action={deleteInstitution} id={i.id} confirmText={t.institutions.confirmDelete(i.nameTh)} /> : null}
              </li>
            ))}
          </ul>
        </Section> : null}

        {member ? <>
        <Section title={t.categories.title}>
          <ActionForm action={addCategory} className="mb-4" data-testid="category-form">
            <div className="grid-category">
              <Field label={t.categories.name}><Input className="input" name="name" placeholder={cm.eg("ค่ากาแฟ")} required /></Field>
              <Field label={t.categories.kind}><Select className="input" name="kind"><option value="expense">{t.categories.expense}</option><option value="income">{t.categories.income}</option></Select></Field>
              <SubmitButton>{cm.add}</SubmitButton>
            </div>
          </ActionForm>
          <div className="flex flex-wrap gap-1.5">
            {cats.map((c) => (
              <form key={c.id} action={toggleCategory}>
                <input type="hidden" name="id" value={c.id} />
                <button title={c.archived ? t.categories.show : t.categories.hide} className={`chip gap-1 ${c.archived ? "line-through opacity-50" : ""} ${c.kind === "income" ? "border-pos/40" : ""}`}><CategoryIcon icon={c.icon} className="size-3.5" />{c.name}</button>
              </form>
            ))}
          </div>
          <p className="mt-2 hint">{t.categories.hint}</p>
        </Section>
        </> : null}
      </div>
    </>
  );
}
