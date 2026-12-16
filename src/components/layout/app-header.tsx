import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";

export type AppNavPage = "today" | "tasks" | "habits" | "finance" | "learning";

type AppHeaderProps = {
  activePage: AppNavPage;
  userEmail?: string | null;
  variant?: "default" | "finance";
};

const NAV_ITEMS: { id: AppNavPage; href: string; label: string }[] = [
  { id: "today", href: "/today", label: "Today" },
  { id: "tasks", href: "/tasks", label: "Tasks" },
  { id: "habits", href: "/habits", label: "Habits" },
  { id: "finance", href: "/finance", label: "Finance" },
  { id: "learning", href: "/learning", label: "Learning" },
];

export function AppHeader({
  activePage,
  userEmail,
  variant = "default",
}: AppHeaderProps) {
  if (variant === "finance") {
    return (
      <header className="fin-topnav">
        <div className="fin-topnav-inner">
          <div className="fin-topnav-left">
            <Link href="/today" className="fin-brand">
              <span className="fin-brand-mark">M</span>
              <span className="fin-brand-name">MyPilot</span>
            </Link>

            <nav aria-label="Primary" className="fin-nav">
              {NAV_ITEMS.map((item) => {
                const isActive = item.id === activePage;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={
                      isActive
                        ? "fin-nav-link fin-nav-link-active"
                        : "fin-nav-link"
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="fin-topnav-right">
            {userEmail ? (
              <span className="fin-user-email">{userEmail}</span>
            ) : null}
            <SignOutButton />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="border-b border-zinc-200/80 bg-white/80 backdrop-blur-sm dark:border-zinc-800/80 dark:bg-zinc-950/80">
      <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/today" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950">
              M
            </span>
            <span className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              MyPilot
            </span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = item.id === activePage;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={
                    isActive
                      ? "rounded-lg bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-950 dark:bg-zinc-900 dark:text-zinc-50"
                      : "rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-4">
          {userEmail ? (
            <span className="hidden text-sm text-zinc-500 dark:text-zinc-400 sm:inline">
              {userEmail}
            </span>
          ) : null}
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
