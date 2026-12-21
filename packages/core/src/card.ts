/**
 * Credit-card cycle helpers. A purchase on or before the statement day belongs to this
 * month's statement; the due date is `dueDay` in the month after the statement.
 */
export interface CardCycle {
  statementDate: Date;
  dueDate: Date;
  periodStart: Date;
}

function clampDay(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}

/** The statement cycle that `on` falls into. */
export function cycleFor(on: Date, statementDay: number, dueDay: number): CardCycle {
  let y = on.getFullYear();
  let m = on.getMonth();
  if (on.getDate() > statementDay) m += 1;
  const statementDate = clampDay(y, m, statementDay);
  const prev = clampDay(y, m - 1, statementDay);
  const periodStart = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1);
  // due date: always dueDay of the month after the statement, even when dueDay > statementDay
  // (statement 3rd, due 23rd → statement 3 Jan is due 23 Feb, after the next cut-off on 3 Feb)
  const dueDate = clampDay(statementDate.getFullYear(), statementDate.getMonth() + 1, dueDay);
  return { statementDate, dueDate, periodStart };
}

/**
 * Statements already closed (statement day before `today`) whose due date hasn't passed, oldest first.
 * Usually one, between the cut-off and the due date; two when the due day falls after the next
 * cut-off (statement 3rd, due 23rd: on 10 Jan both 3 Dec → 23 Jan and 3 Jan → 23 Feb are open).
 */
export function pendingStatements(today: Date, statementDay: number, dueDay: number): CardCycle[] {
  const day = startOfDay(today);
  const current = cycleFor(today, statementDay, dueDay);
  const out: CardCycle[] = [];
  // a due date is at most two months after its statement, so looking back three statements is enough
  for (let back = 3; back >= 1; back--) {
    const st = clampDay(current.statementDate.getFullYear(), current.statementDate.getMonth() - back, statementDay);
    const c = cycleFor(st, statementDay, dueDay);
    if (c.statementDate < day && c.dueDate >= day) out.push(c);
  }
  return out;
}

/**
 * The next payment date by the calendar alone: the oldest closed statement not yet due, else the
 * open cycle. (The API also skips statements already paid off.)
 */
export function nextDue(today: Date, statementDay: number, dueDay: number): CardCycle {
  return pendingStatements(today, statementDay, dueDay)[0] ?? cycleFor(today, statementDay, dueDay);
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
