import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { mergeNotesPreservingHuman } from "@/features/assistant/notes-builder";
import { ASSISTANT_TOOL_REGISTRY } from "@/features/assistant/tools/registry";
import type { StudentNoteItem } from "@/features/assistant/types";

describe("Module 16: assistant memory notes builder & tool registry", () => {
  it("preserves human-edited items and keeps only valid source_email_ids on AI items", () => {
    const existing: StudentNoteItem[] = [
      {
        id: "human-1",
        kind: "fact",
        text: "Note ajoutée par l'employé",
        due_date: null,
        source_email_ids: [],
        edited_by_human: true,
        edited_by: "user-1",
        updated_at: "2026-12-20T00:00:00Z",
      },
      {
        id: "ai-old",
        kind: "pending_action",
        text: "Ancienne note IA",
        due_date: null,
        source_email_ids: ["e-1"],
        edited_by_human: false,
        edited_by: null,
        updated_at: "2026-12-19T00:00:00Z",
      },
    ];

    const merged = mergeNotesPreservingHuman(
      existing,
      [
        {
          kind: "pending_action",
          text: "Envoyer relevé de notes",
          due_date: "2027-01-10",
          source_email_ids: ["e-1", "invented-id"],
        },
      ],
      new Set(["e-1"]),
    );

    expect(merged).toHaveLength(2);
    expect(merged.find((i) => i.id === "human-1")?.edited_by_human).toBe(true);
    const aiItem = merged.find((i) => !i.edited_by_human);
    expect(aiItem?.text).toBe("Envoyer relevé de notes");
    expect(aiItem?.source_email_ids).toEqual(["e-1"]);
  });

  it("registers all 10 read-only assistant tools with zod input schemas", () => {
    const names = ASSISTANT_TOOL_REGISTRY.map((t) => t.name);
    expect(names).toEqual([
      "find_student",
      "get_student_file",
      "get_student_notes",
      "list_applications",
      "list_emails",
      "get_email",
      "search_emails",
      "get_reply_templates",
      "get_university",
      "search_catalog",
    ]);
    for (const tool of ASSISTANT_TOOL_REGISTRY) {
      expect(typeof tool.description).toBe("string");
      expect(tool.inputSchema).toBeDefined();
      expect(typeof tool.execute).toBe("function");
    }
    const mock = new MockLanguageModelV4({ provider: "fake", modelId: "fake-fast" });
    expect(mock.modelId).toBe("fake-fast");
  });
});
