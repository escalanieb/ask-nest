import { useEffect, useRef } from "react";
import type { AscMessage as AscMessageType } from "../../types/asc";
import AscChatInput from "./AscChatInput";
import AscEmptyState from "./AscEmptyState";
import AscMessage from "./AscMessage";
import AscThinkingIndicator from "./AscThinkingIndicator";

interface Props {
  messages: AscMessageType[];
  isStreaming: boolean;
  isLoading: boolean;
  onSend: (message: string) => void;
  onStop: () => void;
}

export default function AscChatView({ messages, isStreaming, isLoading, onSend, onStop }: Props) {
  const messageList = useRef<HTMLDivElement>(null);
  const latestContent = messages.at(-1)?.content;

  useEffect(() => {
    const list = messageList.current;
    if (list) {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      list.scrollTo({
        top: list.scrollHeight,
        behavior: isStreaming || reducedMotion ? "auto" : "smooth",
      });
    }
  }, [messages.length, latestContent, isStreaming]);

  const pendingId = isLoading ? messages.at(-1)?.id : null;

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-slate-100/60">
      <div ref={messageList} className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
        {messages.length === 0 ? (
          <AscEmptyState onSelect={onSend} />
        ) : (
          <div className="mx-auto flex min-w-0 max-w-4xl flex-col gap-3 px-3 py-4 sm:gap-4 sm:px-6 sm:py-6">
            {messages.map((message, index) =>
              message.id === pendingId && !message.content ? null : (
                <AscMessage
                  key={message.id}
                  message={message}
                  streaming={
                    isStreaming && index === messages.length - 1 && Boolean(message.content)
                  }
                />
              ),
            )}
            {isLoading && <AscThinkingIndicator />}
          </div>
        )}
      </div>
      <AscChatInput
        onSend={onSend}
        onStop={onStop}
        isStreaming={isStreaming}
        isLoading={isLoading}
      />
    </section>
  );
}
