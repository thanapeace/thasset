import type { RateDetails } from "@thasset/shared";

/** Every field of one deposit product, in the sections the BOT comparison export uses. */
export function RateDetailPanel({ details, labels }: {
  details: RateDetails;
  labels: { noDetails: string; general: string };
}) {
  if (!details.sections.length) return <p className="hint">{labels.noDetails}</p>;
  return (
    <div className="grid gap-5">
      {details.sections.map((s, n) => (
        <section key={`${s.title}-${n}`} className="min-w-0">
          <h3 className="mb-2 text-base font-semibold">{s.title || labels.general}</h3>
          <dl className="divide-y divide-line rounded-xl border border-line text-sm">
            {s.items.map((i, k) => (
              <div key={`${i.label}-${k}`} className="grid gap-1 px-3 py-2.5 sm:grid-cols-5">
                <dt className="text-ink-3 sm:col-span-2">{i.label}</dt>
                <dd className="whitespace-pre-line break-words text-ink sm:col-span-3">
                  {/^(https?:\/\/|www\.)\S+$/.test(i.value)
                    ? <a className="link break-all" href={/^https?:/.test(i.value) ? i.value : `https://${i.value}`} target="_blank" rel="noopener noreferrer">{i.value}</a>
                    : i.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
