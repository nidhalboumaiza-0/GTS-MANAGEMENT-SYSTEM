import type { ChatCompactionResult, ChatSourceLink, ChatStructuredCard } from "../chat/types";

export interface StreamMetaEvent {
  contextTokens?: number;
  title?: string | null;
  compaction?: ChatCompactionResult | null;
}

export interface StreamEventHandlers {
  onTextDelta: (delta: string) => void;
  onToolStatus: (toolName: string, status: "running" | "done" | "error") => void;
  onSources: (sources: ChatSourceLink[]) => void;
  onCards: (cards: ChatStructuredCard[]) => void;
  onError: (errorKey: string) => void;
  onMeta: (meta: StreamMetaEvent) => void;
}

function handleToolStatus(data: unknown, handlers: StreamEventHandlers) {
  const d = data as { toolName?: string; status?: "running" | "done" | "error" };
  if (d.toolName && d.status) handlers.onToolStatus(d.toolName, d.status);
}

function handleDataEvent(obj: Record<string, unknown>, handlers: StreamEventHandlers) {
  const data = obj.data;
  if (obj.type === "data-sources" && Array.isArray(data)) return handlers.onSources(data as ChatSourceLink[]);
  if (obj.type === "data-cards" && Array.isArray(data)) return handlers.onCards(data as ChatStructuredCard[]);
  if (!data || typeof data !== "object") return;
  if (obj.type === "data-tool-status") return handleToolStatus(data, handlers);
  if (obj.type === "data-error") return handlers.onError((data as { errorKey?: string }).errorKey ?? "genericError");
  if (obj.type === "data-meta") handlers.onMeta(data as StreamMetaEvent);
}

function dispatchSsePayload(rawJson: string, handlers: StreamEventHandlers) {
  try {
    const obj = JSON.parse(rawJson) as Record<string, unknown>;
    if (obj.type === "text-delta" && typeof obj.delta === "string") handlers.onTextDelta(obj.delta);
    else handleDataEvent(obj, handlers);
  } catch {
    // Ignore malformed SSE chunk.
  }
}

export async function consumeChatUiStream(response: Response, handlers: StreamEventHandlers): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (payload && payload !== "[DONE]") dispatchSsePayload(payload, handlers);
    }
  }
}
