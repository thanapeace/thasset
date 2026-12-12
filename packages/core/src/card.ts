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

/** Next due date on or after `today` for the most recent closed statement. */
export function nextDue(today: Date, statementDay: number, dueDay: number): CardCycle {
  const current = cycleFor(today, statementDay, dueDay);
  const prevStatement = clampDay(current.statementDate.getFullYear(), current.statementDate.getMonth() - 1, statementDay);
  const prev = cycleFor(prevStatement, statementDay, dueDay);
  return prev.dueDate >= startOfDay(today) ? prev : current;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
