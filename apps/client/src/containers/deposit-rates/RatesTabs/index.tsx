import Link from "next/link";
import { PATHS } from "@/constants/path";

/** Deposit rates | exchange rates, as pill tabs under the page header. */
export function RatesTabs({ active, labels }: { active: "deposit" | "fx"; labels: { deposit: string; fx: string } }) {
  return (
    <nav className="seg mb-4" aria-label={`${labels.deposit} / ${labels.fx}`}>
      <Link href={PATHS.DEPOSIT_RATES} className="seg-item" aria-current={active === "deposit" ? "page" : undefined}>{labels.deposit}</Link>
      <Link href={`${PATHS.DEPOSIT_RATES}?tab=fx`} className="seg-item" aria-current={active === "fx" ? "page" : undefined}>{labels.fx}</Link>
    </nav>
  );
}
