import { LanguageSwitch } from "@/components/LanguageSwitch";

/** Sign-in / sign-up: a single centred card, no app chrome. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <p className="text-wordmark mb-6 text-center text-2xl font-semibold tracking-brand">THAsseT</p>
        {children}
        <LanguageSwitch className="mx-auto mt-4 w-48" />
      </div>
    </main>
  );
}
