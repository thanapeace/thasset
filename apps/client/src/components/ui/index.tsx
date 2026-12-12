export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-ink-2">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/** A key figure. `highlight` puts the page's lead figure on the brand gradient. */
export function Stat({ label, children, hint, highlight = false }: { label: string; children: React.ReactNode; hint?: React.ReactNode; highlight?: boolean }) {
  return (
    <div className={`${highlight ? "card-highlight" : "card"} card-pad`}>
      <div className="hint">{label}</div>
      <div className="mt-1 font-heading text-2xl font-semibold tracking-tight">{children}</div>
      {hint ? <div className="mt-1 text-xs text-ink-2">{hint}</div> : null}
    </div>
  );
}

export function Section({ title, children, actions, className = "" }: { title: string; children: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-(--card-pad) pt-(--card-pad)">
        <h2 className="text-lg font-semibold">{title}</h2>
        {actions}
      </div>
      <div className="card-pad">{children}</div>
    </section>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-ink-3">{children}</p>;
}

export function BankDot({ color, name }: { color?: string | null; name?: string | null }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="inline-block size-2.5 rounded-full" style={{ background: color ?? "var(--ink-3)" }} />
      {name ?? "—"}
    </span>
  );
}
