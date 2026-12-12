import {
  ArrowLeftRight,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  CreditCard,
  Landmark,
  LogOut,
  type LucideIcon,
  Monitor,
  Moon,
  Percent,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  Sprout,
  Sun,
  TrendingUp,
  House,
} from "lucide-react";

/** App icon names → Lucide icons (https://lucide.dev/icons). Add new icons here. */
const ICONS = {
  home: House,
  transactions: ArrowLeftRight,
  bank: Landmark,
  card: CreditCard,
  loans: CalendarCheck,
  insurance: ShieldCheck,
  investments: TrendingUp,
  rates: Percent,
  retirement: Sprout,
  tax: ReceiptText,
  settings: Settings,
  logout: LogOut,
  sun: Sun,
  moon: Moon,
  monitor: Monitor,
  sidebarClose: ChevronLeft,
  sidebarOpen: ChevronRight,
  user: CircleUserRound,
  plus: Plus,
  chevronRight: ChevronRight,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** Outline icon in currentColor, sized by className. */
export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  const Glyph = ICONS[name];
  return <Glyph aria-hidden strokeWidth={1.75} className={`shrink-0 ${className}`} />;
}
