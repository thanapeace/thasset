import { markStatementPaid } from "@/app/api/credit-cards/actions/credit-card.action";
import { SubmitButton } from "@/components/SubmitButton";

/**
 * "Paid" on a card's closed statement: marks it paid (status only). No transaction is recorded and
 * what the card owes stays the same. With `marked`, the button clears the mark instead.
 */
export function PayStatement({ cardId, statementDate, marked, label, note }: {
  cardId: number; statementDate: string; marked: boolean; label: string; note: string;
}) {
  return (
    <form action={markStatementPaid} className="mt-3 flex flex-wrap items-center gap-2" data-testid="pay-statement">
      <input type="hidden" name="id" value={cardId} />
      <input type="hidden" name="statementDate" value={marked ? "" : statementDate} />
      <SubmitButton>{label}</SubmitButton>
      <span className="hint">{note}</span>
    </form>
  );
}
