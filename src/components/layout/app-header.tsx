import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";

export type AppNavPage =
  | "today"
  | "tasks"
  | "habits"
  | "finance"
  | "learning"
  | "calendar"
  | "assistant";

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
  { id: "calendar", href: "/calendar", label: "Calendar" },
  { id: "assistant", href: "/assistant", label: "Assistant" },
];

export function AppHeader({ activePage, userEmail }: AppHeaderProps) {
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
