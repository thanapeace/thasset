/**
 * Credit-card cycle helpers. A purchase on or before the statement day belongs to this
 * month's statement; the due date is the first `dueDay` after the statement.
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
  // due date: the first dueDay after the statement (statement 3rd, due 23rd → 3 Dec is due 23 Dec;
  // statement 19th, due 3rd → 19 Dec is due 3 Jan)
  const dueDate = clampDay(statementDate.getFullYear(), statementDate.getMonth() + (dueDay > statementDay ? 0 : 1), dueDay);
  return { statementDate, dueDate, periodStart };
}

/**
 * Statements already closed (statement day before `today`) whose due date hasn't passed, oldest first:
 * one between the cut-off and the due date, none after it.
 */
export function pendingStatements(today: Date, statementDay: number, dueDay: number): CardCycle[] {
  const day = startOfDay(today);
  const current = cycleFor(today, statementDay, dueDay);
  const out: CardCycle[] = [];
  // a bill is due before or on the next cut-off; one more is looked at for short months
  for (let back = 2; back >= 1; back--) {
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
