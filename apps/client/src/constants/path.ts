/** Central route paths. */
export const PATHS = {
  HOME: "/",
  TRANSACTIONS: "/transactions",
  ACCOUNTS: "/accounts",
  CREDIT_CARDS: "/credit-cards",
  LOANS: "/loans",
  INSURANCE: "/insurance",
  INVESTMENTS: "/investments",
  DEPOSIT_RATES: "/deposit-rates",
  RETIREMENT: "/retirement",
  TAX: "/tax",
  SETTINGS: "/settings",
  LOGIN: "/login",
  REGISTER: "/register",
  /** Creates a guest account, then continues to `?next=`. */
  START: "/start",
  /** Starts "Sign in with Google" (also links Google to the signed-in account). */
  GOOGLE: "/auth/google",
  GOOGLE_CALLBACK: "/auth/google/callback",
  LOGOUT: "/logout",
  EXPORT: "/api/export",
} as const;
