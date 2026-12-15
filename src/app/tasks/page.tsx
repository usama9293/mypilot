import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { TasksWorkspace } from "@/components/tasks/tasks-workspace";
import { getTodayIsoInTimezone } from "@/lib/validations/tasks";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Tasks — MyPilot",
  description: "Manage your tasks and priorities in MyPilot.",
};

const DEFAULT_TIMEZONE = "Asia/Karachi";

async function TasksContent() {
  await io();
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login?next=/tasks");
  }

  const [{ data: profile }, { data: tasks, error: tasksError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("timezone")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("tasks")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("priority", { ascending: true })
        .order("due_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: false }),
    ]);

  const timezone = profile?.timezone?.trim() || DEFAULT_TIMEZONE;
  const todayIso = getTodayIsoInTimezone(timezone);

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <AppHeader activePage="tasks" userEmail={user.email} />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-10 sm:px-6">
        <TasksWorkspace
          tasks={tasks ?? []}
          todayIso={todayIso}
          loadError={
            tasksError
              ? "Unable to load your tasks right now. Please refresh and try again."
              : undefined
          }
        />
      </main>
    </div>
  );
}

function TasksFallback() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-zinc-950">
      <div className="flex items-center gap-2.5 text-sm text-zinc-500 dark:text-zinc-400">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
        Loading your tasks…
      </div>
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<TasksFallback />}>
      <TasksContent />
    </Suspense>
  );
}
