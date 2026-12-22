import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AssistantWorkspace } from "@/components/ai/assistant-workspace";
import type { ChatMessageItem } from "@/components/ai/chat-message-list";
import { AppHeader } from "@/components/layout/app-header";
import type { AiQuotaInfo } from "@/lib/ai/chat-stream";
import { getDashboardDateContext } from "@/lib/dashboard/date-context";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Assistant — MyPilot",
  description:
    "Chat with your read-only personal AI assistant across Tasks, Habits, Finance, and Learning.",
};

const uuidSchema = z.uuid();
const DEFAULT_AI_DAILY_LIMIT = 100;

type AssistantSearchParams = Promise<{
  c?: string | string[];
}>;

function extractConversationIdParam(
  value: string | string[] | undefined
): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate) return null;
  return uuidSchema.safeParse(candidate).success ? candidate : null;
}

async function AssistantContent({
  searchParams,
}: {
  searchParams: AssistantSearchParams;
}) {
  await io();
  const [cookieStore, resolvedParams] = await Promise.all([
    cookies(),
    searchParams,
  ]);
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login?next=/assistant");
  }

  const requestedConversationId = extractConversationIdParam(resolvedParams.c);

  const [{ data: profile }, { data: conversationsData, error: convError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("timezone, ai_daily_limit")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("ai_conversations")
        .select("id, title, updated_at")
        .eq("user_id", user.id)
        .is("archived_at", null)
        .order("updated_at", { ascending: false })
        .limit(50),
    ]);

  const dateContext = getDashboardDateContext({
    timezone: profile?.timezone,
  });

  const dailyLimit =
    typeof profile?.ai_daily_limit === "number" &&
    Number.isInteger(profile.ai_daily_limit) &&
    profile.ai_daily_limit >= 0
      ? profile.ai_daily_limit
      : DEFAULT_AI_DAILY_LIMIT;

  const conversations = conversationsData ?? [];
  const activeConversation = requestedConversationId
    ? (conversations.find((c) => c.id === requestedConversationId) ?? null)
    : null;

  const [usageResult, messagesResult] = await Promise.all([
    supabase
      .from("ai_daily_usage")
      .select("request_count")
      .eq("user_id", user.id)
      .eq("usage_date", dateContext.todayIso)
      .maybeSingle(),
    activeConversation
      ? supabase
          .from("ai_messages")
          .select("id, role, content, created_at")
          .eq("conversation_id", activeConversation.id)
          .eq("user_id", user.id)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const usedCount =
    !usageResult.error && typeof usageResult.data?.request_count === "number"
      ? usageResult.data.request_count
      : 0;

  const initialQuota: AiQuotaInfo = {
    used: usedCount,
    limit: dailyLimit,
    remaining: Math.max(0, dailyLimit - usedCount),
    usageDate: dateContext.todayIso,
  };

  const initialMessages: ChatMessageItem[] = (messagesResult.data ?? [])
    .filter(
      (m): m is typeof m & { role: "user" | "assistant" } =>
        m.role === "user" || m.role === "assistant"
    )
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.created_at,
    }));

  const loadError = convError
    ? "Unable to load your conversations right now. Please refresh and try again."
    : messagesResult.error
      ? "Unable to load messages for this conversation. Please refresh and try again."
      : requestedConversationId && !activeConversation
        ? "That conversation could not be found."
        : undefined;

  return (
    <div className="app-shell font-sans">
      <AppHeader activePage="assistant" userEmail={user.email} />

      <main className="app-main flex flex-col">
        <AssistantWorkspace
          key={activeConversation?.id ?? "new"}
          initialConversations={conversations}
          initialConversationId={activeConversation?.id ?? null}
          initialConversationTitle={activeConversation?.title ?? null}
          initialMessages={initialMessages}
          initialQuota={initialQuota}
          loadError={loadError}
        />
      </main>
    </div>
  );
}

function AssistantFallback() {
  return (
    <div className="app-shell font-sans">
      <div className="fin-topnav h-16" />
      <main
        role="status"
        aria-label="Loading assistant"
        className="app-main flex flex-col gap-8 animate-pulse"
      >
        <div className="space-y-2 border-b border-[#2a2f38] pb-6">
          <div className="h-3 w-24 rounded bg-[#1b1e24]" />
          <div className="h-9 w-56 rounded-lg bg-[#1b1e24]" />
          <div className="h-4 w-96 max-w-full rounded bg-[#1b1e24]/70" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div className="hidden h-[560px] rounded-2xl border border-[#2a2f38] bg-[#14161b] lg:block" />
          <div className="h-[560px] rounded-2xl border border-[#2a2f38] bg-[#14161b]" />
        </div>
      </main>
    </div>
  );
}

export default function AssistantPage({
  searchParams,
}: {
  searchParams: AssistantSearchParams;
}) {
  return (
    <Suspense fallback={<AssistantFallback />}>
      <AssistantContent searchParams={searchParams} />
    </Suspense>
  );
}
