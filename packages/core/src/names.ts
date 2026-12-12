/**
 * "SCBS&P500FUND(SCBS&P500E)" → "SCBS&P500E", "SCBWORLD(SCBWORLD(E))" → "SCBWORLD(E)": a fund
 * named as one word with its class code right after in parentheses shows just the code.
 * Anything else ("Fund name (TH)", "PTT") is left as it is.
 */
export function shortHoldingName(name: string): string {
  const m = name.trim().match(/^([^\s()]+)\((.+)\)$/);
  if (!m) return name;
  const inner = m[2]!.trim();
  // the parentheses inside must balance, or the outer ")" wasn't the closing one
  let depth = 0;
  for (const ch of inner) {
    if (ch === "(") depth++;
    else if (ch === ")" && --depth < 0) return name;
  }
  return depth === 0 && inner ? inner : name;
}
