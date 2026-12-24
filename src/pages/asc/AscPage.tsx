import { useEffect, useRef, useState } from "react";
import { PanelLeftOpen, Sparkles } from "lucide-react";
import AscChatView from "../../components/asc/AscChatView";
import AscConversationSidebar from "../../components/asc/AscConversationSidebar";
import { useAscStore } from "../../stores/useAscStore";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";

export default function AscPage() {
  const [historyOpen, setHistoryOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const desktop = useMediaQuery("(min-width: 64rem)");
  const historyTrigger = useRef<HTMLButtonElement>(null);
  const conversationId = useAscStore((state) => state.conversationId);
  const messages = useAscStore((state) => state.messages);
  const isStreaming = useAscStore((state) => state.isStreaming);
  const isLoading = useAscStore((state) => state.isLoading);
  const error = useAscStore((state) => state.error);
  const conversations = useAscStore((state) => state.conversations);
  const conversationsLoading = useAscStore((state) => state.conversationsLoading);
  const sendMessage = useAscStore((state) => state.sendMessage);
  const cancelStream = useAscStore((state) => state.cancelStream);
  const loadConversation = useAscStore((state) => state.loadConversation);
  const newConversation = useAscStore((state) => state.newConversation);
  const loadConversations = useAscStore((state) => state.loadConversations);
  const deleteConversation = useAscStore((state) => state.deleteConversation);
  const clearError = useAscStore((state) => state.clearError);

  useEffect(() => {
    void loadConversations();
    return cancelStream;
  }, [cancelStream, loadConversations]);

  const historyProps = {
    conversations,
    activeId: conversationId,
    loading: conversationsLoading,
    onNew: () => {
      newConversation();
      setMobileHistoryOpen(false);
    },
    onLoad: (id: number) => {
      void loadConversation(id);
      setMobileHistoryOpen(false);
    },
    onDelete: (id: number) => void deleteConversation(id),
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-slate-50">
      <header className="z-10 shrink-0 border-b border-[#e5e7eb] bg-white/80 px-3 py-1.5 backdrop-blur-sm lg:px-6 lg:py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 lg:gap-3">
            {desktop && !historyOpen && (
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                aria-label="Show conversation history"
                className="flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <PanelLeftOpen className="size-4" />
              </button>
            )}
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-team-soft">
              <Sparkles className="size-4 text-team" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold leading-none text-[#374151]">
                ASC GPT
              </h1>
              <p className="mt-0.5 truncate text-xs text-[#6b7280]">AI Legislative Advisor</p>
            </div>
          </div>
          <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wide text-emerald-700 sm:inline-flex">
            Knowledge grounded
          </span>
          {!desktop && (
            <button
              ref={historyTrigger}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={mobileHistoryOpen}
              onClick={() => setMobileHistoryOpen(true)}
              className="min-h-[44px] shrink-0 rounded-lg px-2 text-sm font-semibold text-team hover:bg-team-soft"
            >
              History
            </button>
          )}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex min-w-0 shrink-0 items-center justify-between gap-2 border-b border-team bg-team-soft px-3 py-2 text-xs text-team sm:px-5"
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">{error}</span>
          <button type="button" onClick={clearError} className="ml-3 font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      <main className="flex min-h-0 flex-1 overflow-hidden">
        {desktop && historyOpen && (
          <AscConversationSidebar {...historyProps} onCollapse={() => setHistoryOpen(false)} />
        )}
        <AscChatView
          messages={messages}
          isStreaming={isStreaming}
          isLoading={isLoading}
          onSend={(message) => void sendMessage(message)}
          onStop={cancelStream}
        />
      </main>
      <Dialog open={!desktop && mobileHistoryOpen} onOpenChange={setMobileHistoryOpen}>
        <DialogContent finalFocus={historyTrigger} className="flex flex-col gap-3 overflow-hidden">
          <DialogTitle className="min-h-8 pr-12 pt-2">Conversation history</DialogTitle>
          <AscConversationSidebar {...historyProps} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
