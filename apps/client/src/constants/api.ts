/** API endpoints, relative to `${API_BASE_URL}/v1`. */
const q = (params: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const API = {
  AUTH: { PROVIDERS: "/auth/providers", GOOGLE: "/auth/google", ME: "/auth/me", GUEST: "/auth/guest", REGISTER: "/auth/register", LOGIN: "/auth/login", PASSWORD: "/auth/password", ACCOUNT: "/auth/account" },
  INSTITUTIONS: { ROOT: "/institutions", BY_ID: (id: number) => `/institutions/${id}` },
  CATEGORIES: {
    LIST: (includeArchived = false) => `/categories${q({ includeArchived: includeArchived || undefined })}`,
    ROOT: "/categories",
    TOGGLE_ARCHIVE: (id: number) => `/categories/${id}/toggle-archive`,
  },
  ACCOUNTS: {
    LIST: (includeArchived = false) => `/accounts${q({ includeArchived: includeArchived || undefined })}`,
    ROOT: "/accounts",
    BY_ID: (id: number) => `/accounts/${id}`,
    TOGGLE_ARCHIVE: (id: number) => `/accounts/${id}/toggle-archive`,
  },
  CARDS: {
    LIST: (includeArchived = false) => `/cards${q({ includeArchived: includeArchived || undefined })}`,
    ROOT: "/cards",
    BY_ID: (id: number) => `/cards/${id}`,
    TOGGLE_ARCHIVE: (id: number) => `/cards/${id}/toggle-archive`,
    STATEMENT_PAID: (id: number) => `/cards/${id}/statement-paid`,
  },
  INSURANCE: {
    ROOT: "/insurance",
    BY_ID: (id: number) => `/insurance/${id}`,
  },
  LOANS: {
    LIST: (includeArchived = false) => `/loans${q({ includeArchived: includeArchived || undefined })}`,
    ROOT: "/loans",
    BY_ID: (id: number) => `/loans/${id}`,
  },
  TRANSACTIONS: {
    LIST: (month: string, account?: number) => `/transactions${q({ month, account })}`,
    ROOT: "/transactions",
    BY_ID: (id: number) => `/transactions/${id}`,
    CASHFLOW: (months: number) => `/transactions/cashflow${q({ months })}`,
    EXPENSE_BY_CATEGORY: (month: string) => `/transactions/expense-by-category${q({ month })}`,
  },
  RECURRING: {
    ROOT: "/recurring-transfers",
    BY_ID: (id: number) => `/recurring-transfers/${id}`,
  },
  HOLDINGS: {
    LIST: (includeArchived = false) => `/holdings${q({ includeArchived: includeArchived || undefined })}`,
    ROOT: "/holdings",
    BY_ID: (id: number) => `/holdings/${id}`,
    REFRESH_ALL: "/holdings/refresh",
    SEC_FUND: (projId: string, cls?: string | null) => `/holdings/sec-fund/${encodeURIComponent(projId)}${q({ cls: cls || undefined })}`,
    REFRESH: (id: number) => `/holdings/${id}/refresh`,
    MANUAL_PRICE: (id: number) => `/holdings/${id}/manual-price`,
    SEC_SEARCH: (query: string) => `/holdings/sec-search${q({ q: query })}`,
    SYMBOL_SEARCH: (query: string) => `/holdings/symbol-search${q({ q: query })}`,
  },
  RATES: {
    LIST: (f: { type?: string; term?: string; bank?: string } = {}) => `/rates${q(f)}`,
    ROOT: "/rates",
    BY_ID: (id: number) => `/rates/${id}`,
    DETAILS: (id: number) => `/rates/${id}/details`,
    IMPORT: "/rates/import",
    FX: "/rates/fx",
    FX_REFRESH: "/rates/fx/refresh",
  },
  RETIREMENT: { PLAN: "/retirement/plan", PROJECTION: "/retirement/projection" },
  SETTINGS: {
    SOURCES: "/settings/sources",
    INTEGRATIONS: "/settings/integrations",
    INTEGRATION: (key: string) => `/settings/integrations/${key}`,
    JOB_RUNS: (limit: number) => `/settings/job-runs${q({ limit })}`,
    PRICE_SHEET: "/settings/price-sheet",
    EDGAR_CONTACT: "/settings/edgar-contact",
    EDGAR_TEST: "/settings/edgar-contact/test",
    PRICE_SHEET_HOLDINGS: "/settings/price-sheet/holdings",
  },
  TAX: "/tax",
  EXPORT: "/export",
  IMPORT: "/import",
} as const;
