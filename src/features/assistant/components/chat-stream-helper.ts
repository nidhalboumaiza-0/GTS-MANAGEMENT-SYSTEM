import type { ChatSourceLink, ChatStructuredCard } from "../chat/types";

export interface StreamEventHandlers {
  onTextDelta: (delta: string) => void;
  onToolStatus: (toolName: string, status: "running" | "done" | "error") => void;
  onSources: (sources: ChatSourceLink[]) => void;
  onCards: (cards: ChatStructuredCard[]) => void;
}

function handleDataEvent(obj: Record<string, unknown>, handlers: StreamEventHandlers) {
  if (obj.type === "data-tool-status" && obj.data && typeof obj.data === "object") {
    const d = obj.data as { toolName?: string; status?: "running" | "done" | "error" };
    if (d.toolName && d.status) handlers.onToolStatus(d.toolName, d.status);
  } else if (obj.type === "data-sources" && Array.isArray(obj.data)) {
    handlers.onSources(obj.data as ChatSourceLink[]);
  } else if (obj.type === "data-cards" && Array.isArray(obj.data)) {
    handlers.onCards(obj.data as ChatStructuredCard[]);
  }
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
