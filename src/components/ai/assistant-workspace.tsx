"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  createConversationAction,
  deleteConversationAction,
  renameConversationAction,
} from "@/app/actions/ai";
import { ChatComposer } from "@/components/ai/chat-composer";
import {
  type ChatMessageItem,
  ChatMessageList,
} from "@/components/ai/chat-message-list";
import {
  ConversationSidebar,
  type ConversationSummary,
} from "@/components/ai/conversation-sidebar";
import { DeleteConversationDialog } from "@/components/ai/delete-conversation-dialog";
import type { AiQuotaInfo } from "@/lib/ai/chat-stream";
import { readAiChatSseStream } from "@/lib/ai/sse-client";
import { DEFAULT_AI_CONVERSATION_TITLE } from "@/lib/validations/ai";

type AssistantWorkspaceProps = {
  initialConversations: ConversationSummary[];
  initialConversationId: string | null;
  initialConversationTitle: string | null;
  initialMessages: ChatMessageItem[];
  initialQuota: AiQuotaInfo | null;
  loadError?: string;
};

export function AssistantWorkspace({
  initialConversations,
  initialConversationId,
  initialConversationTitle,
  initialMessages,
  initialQuota,
  loadError,
}: AssistantWorkspaceProps) {
  const router = useRouter();
  const [conversations, setConversations] =
    useState<ConversationSummary[]>(initialConversations);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(initialConversationId);
  const [activeTitle, setActiveTitle] = useState<string>(
    initialConversationTitle ?? DEFAULT_AI_CONVERSATION_TITLE
  );
  const [messages, setMessages] = useState<ChatMessageItem[]>(initialMessages);
  const [quota, setQuota] = useState<AiQuotaInfo | null>(initialQuota);

  const [draft, setDraft] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(
    loadError ?? null
  );
  const [deletingConversation, setDeletingConversation] =
    useState<ConversationSummary | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMutatingConversation, startTransition] = useTransition();

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamingText("");
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isStreaming) {
        return;
      }

      setErrorMessage(null);
      setDraft("");
      setIsStreaming(true);
      setStreamingText("");

      const optimisticUserMessage: ChatMessageItem = {
        id: `temp-user-${Date.now()}`,
        role: "user",
        content: text,
      };
      setMessages((prev) => [...prev, optimisticUserMessage]);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify(
            activeConversationId
              ? { message: text, conversationId: activeConversationId }
              : { message: text }
          ),
          signal: controller.signal,
        });

        if (!response.ok) {
          let serverError = "Unable to reach the assistant. Please try again.";
          try {
            const errJson = (await response.json()) as {
              error?: unknown;
              quota?: AiQuotaInfo;
            };
            if (typeof errJson.error === "string" && errJson.error.trim()) {
              serverError = errJson.error;
            }
            if (errJson.quota && typeof errJson.quota === "object") {
              setQuota(errJson.quota);
            }
          } catch {
            // Keep default safe message
          }

          // Remove optimistic user bubble when request was rejected before streaming (400/401/404/429/500)
          setMessages((prev) =>
            prev.filter((m) => m.id !== optimisticUserMessage.id)
          );
          setDraft(text);
          setErrorMessage(serverError);
          return;
        }

        if (!response.body) {
          setErrorMessage(
            "Streaming response was unavailable. Please try again."
          );
          return;
        }

        let accumulated = "";
        let receivedDone = false;
        let receivedError = false;

        const reader = response.body.getReader();
        await readAiChatSseStream(reader, (event) => {
          if (event.event === "meta") {
            const { conversationId, conversationTitle, quota: nextQuota } =
              event.data;
            setActiveConversationId(conversationId);
            setActiveTitle(conversationTitle);
            setQuota(nextQuota);

            setConversations((prev) => {
              const nowIso = new Date().toISOString();
              const exists = prev.some((c) => c.id === conversationId);
              if (exists) {
                return [
                  {
                    id: conversationId,
                    title: conversationTitle,
                    updated_at: nowIso,
                  },
                  ...prev.filter((c) => c.id !== conversationId),
                ];
              }
              return [
                {
                  id: conversationId,
                  title: conversationTitle,
                  updated_at: nowIso,
                },
                ...prev,
              ];
            });

            if (
              typeof window !== "undefined" &&
              window.location.search !== `?c=${conversationId}`
            ) {
              window.history.replaceState(
                null,
                "",
                `/assistant?c=${conversationId}`
              );
            }
          } else if (event.event === "chunk") {
            accumulated += event.data.text;
            setStreamingText(accumulated);
          } else if (event.event === "done") {
            receivedDone = true;
            const finalContent = accumulated.trim();
            if (finalContent.length > 0) {
              setMessages((prev) => [
                ...prev,
                {
                  id: event.data.messageId,
                  role: "assistant",
                  content: finalContent,
                },
              ]);
            }
            setStreamingText("");
          } else if (event.event === "error") {
            receivedError = true;
            setStreamingText("");
            setErrorMessage(event.data.message);
          }
        });

        if (!receivedDone && !receivedError && !controller.signal.aborted) {
          setStreamingText("");
          setErrorMessage(
            "The assistant stream ended unexpectedly. Please try again."
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorMessage(
          "Connection interrupted while generating a response. Please try again."
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
        setStreamingText("");
      }
    },
    [activeConversationId, isStreaming]
  );

  const handleNewConversation = useCallback(() => {
    if (isStreaming) return;
    setErrorMessage(null);
    startTransition(async () => {
      const result = await createConversationAction();
      if (result.status === "success" && result.conversationId) {
        router.push(`/assistant?c=${result.conversationId}`);
        router.refresh();
      } else {
        setErrorMessage(
          result.message ?? "Unable to create a new conversation."
        );
      }
    });
  }, [isStreaming, router]);

  const handleRenameConversation = useCallback(
    async (id: string, title: string): Promise<boolean> => {
      setErrorMessage(null);
      const result = await renameConversationAction({ id, title });
      if (result.status !== "success") {
        setErrorMessage(result.message ?? "Unable to rename conversation.");
        return false;
      }

      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title } : c))
      );
      if (activeConversationId === id) {
        setActiveTitle(title);
      }
      router.refresh();
      return true;
    },
    [activeConversationId, router]
  );

  const handleConfirmDelete = useCallback(() => {
    if (!deletingConversation) return;
    const targetId = deletingConversation.id;
    setErrorMessage(null);

    startTransition(async () => {
      const result = await deleteConversationAction({ id: targetId });
      setDeletingConversation(null);
      if (result.status !== "success") {
        setErrorMessage(result.message ?? "Unable to delete conversation.");
        return;
      }

      setConversations((prev) => prev.filter((c) => c.id !== targetId));
      if (activeConversationId === targetId) {
        router.push("/assistant");
      }
      router.refresh();
    });
  }, [activeConversationId, deletingConversation, router]);

  const isQuotaExhausted = quota !== null && quota.remaining <= 0;

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Page header matching Finance reference hierarchy */}
      <header className="flex flex-col gap-4 border-b border-[#2a2f38] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#a7b0bc]">
            Personal AI
          </p>
          <h1 className="mt-1 text-[32px] leading-[1.18] font-semibold tracking-[-0.025em] text-zinc-50">
            AI Assistant
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] leading-[1.45] text-[#a7b0bc]">
            Ask questions and plan your day with read-only context from your
            tasks, habits, finances, and learning progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen((open) => !open)}
            aria-expanded={isMobileSidebarOpen}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#2a2f38] bg-[#14161b] px-3.5 text-sm font-medium text-zinc-200 transition-colors hover:border-[#3d4554] hover:bg-[#1b1e24] lg:hidden"
          >
            <span>
              {isMobileSidebarOpen ? "Hide conversations" : "Conversations"}
            </span>
            <span className="rounded-full bg-[#1b1e24] px-2 py-0.5 text-xs tabular-nums text-[#a7b0bc]">
              {conversations.length}
            </span>
          </button>

          {quota ? (
            <div
              className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-xs font-medium tabular-nums ${
                isQuotaExhausted
                  ? "border-red-900/60 bg-red-950/50 text-red-300"
                  : "border-[#2a2f38] bg-[#14161b] text-zinc-200"
              }`}
              title={`Used ${quota.used} of ${quota.limit} daily AI messages (${quota.usageDate})`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  isQuotaExhausted ? "bg-red-400" : "bg-emerald-400"
                }`}
              />
              <span>
                {quota.remaining} / {quota.limit} messages left today
              </span>
            </div>
          ) : null}
        </div>
      </header>

      {/* Balanced 2-column chat workspace inside centered 1440px container */}
      <div className="grid flex-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-stretch">
        {/* Sidebar */}
        <div
          className={`${
            isMobileSidebarOpen ? "block" : "hidden"
          } lg:block lg:h-[calc(100vh-275px)] lg:min-h-[540px] lg:max-h-[760px]`}
        >
          <ConversationSidebar
            conversations={conversations}
            activeConversationId={activeConversationId}
            isBusy={isStreaming || isMutatingConversation}
            onNewConversation={handleNewConversation}
            onRenameConversation={handleRenameConversation}
            onRequestDelete={setDeletingConversation}
            onSelectConversation={() => setIsMobileSidebarOpen(false)}
          />
        </div>

        {/* Main chat panel */}
        <section
          aria-label="Assistant chat"
          className="flex min-h-[520px] flex-col overflow-hidden rounded-2xl border border-[#2a2f38] bg-[#14161b] shadow-xs lg:h-[calc(100vh-275px)] lg:min-h-[540px] lg:max-h-[760px]"
        >
          {/* Active thread bar */}
          <div className="flex items-center justify-between gap-3 border-b border-[#2a2f38] px-5 py-3.5">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold tracking-tight text-zinc-50">
                {activeTitle}
              </h2>
              <p className="text-xs text-[#a7b0bc]">
                Read-only workspace assistant
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-[#2a2f38] bg-[#1b1e24] px-2.5 py-0.5 text-[11px] font-medium text-[#a7b0bc]">
              {messages.length}{" "}
              {messages.length === 1 ? "message" : "messages"}
            </span>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mx-4 mt-4 flex items-start justify-between gap-3 rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-200 sm:mx-6"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="shrink-0 rounded-md p-0.5 opacity-70 hover:opacity-100"
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                </svg>
              </button>
            </div>
          ) : null}

          <ChatMessageList
            messages={messages}
            streamingText={streamingText}
            isStreaming={isStreaming}
            onSelectStarterPrompt={(prompt) => {
              if (!isStreaming && !isQuotaExhausted) {
                void sendMessage(prompt);
              }
            }}
          />

          <ChatComposer
            value={draft}
            onChange={setDraft}
            onSubmit={() => {
              void sendMessage(draft);
            }}
            onStop={handleStopStreaming}
            isStreaming={isStreaming}
            isQuotaExhausted={isQuotaExhausted}
          />
        </section>
      </div>

      {deletingConversation ? (
        <DeleteConversationDialog
          conversation={deletingConversation}
          isDeleting={isMutatingConversation}
          onCancel={() => setDeletingConversation(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}
    </div>
  );
}
