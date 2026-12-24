import "server-only";
import type { z } from "zod";
import {
  getEmailInput,
  getEmailTool,
  getReplyTemplatesInput,
  getReplyTemplatesTool,
  getUniversityInput,
  getUniversityTool,
  listEmailsInput,
  listEmailsTool,
  searchCatalogInput,
  searchCatalogTool,
  searchEmailsInput,
  searchEmailsTool,
} from "./email-catalog-tools";
import {
  findStudentInput,
  findStudentTool,
  getStudentFileTool,
  getStudentNotesTool,
  listApplicationsTool,
  studentIdInput,
  type AssistantToolContext,
} from "./student-tools";

export interface RegisteredAssistantTool {
  name: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  execute: (ctx: AssistantToolContext, rawInput: unknown) => Promise<unknown>;
}

function defineTool<TInput extends z.ZodTypeAny>(spec: {
  name: string;
  description: string;
  inputSchema: TInput;
  execute: (ctx: AssistantToolContext, input: z.infer<TInput>) => Promise<unknown>;
}): RegisteredAssistantTool {
  return {
    name: spec.name,
    description: spec.description,
    inputSchema: spec.inputSchema,
    execute: (ctx, rawInput) => spec.execute(ctx, spec.inputSchema.parse(rawInput)),
  };
}

export const ASSISTANT_TOOL_REGISTRY: ReadonlyArray<RegisteredAssistantTool> = [
  defineTool({ name: "find_student", description: "Search students by Latin or Arabic name (fuzzy). Returns all candidates when ambiguous.", inputSchema: findStudentInput, execute: findStudentTool }),
  defineTool({ name: "get_student_file", description: "Get a student's safe profile summary, non-sensitive documents, applications, and tasks.", inputSchema: studentIdInput, execute: getStudentFileTool }),
  defineTool({ name: "get_student_notes", description: "Get the structured AI and human memory notes for a student.", inputSchema: studentIdInput, execute: getStudentNotesTool }),
  defineTool({ name: "list_applications", description: "List university applications for a student.", inputSchema: studentIdInput, execute: listApplicationsTool }),
  defineTool({ name: "list_emails", description: "List recent non-restricted email summaries for a student.", inputSchema: listEmailsInput, execute: listEmailsTool }),
  defineTool({ name: "get_email", description: "Get a single non-restricted email with truncated plain-text body.", inputSchema: getEmailInput, execute: getEmailTool }),
  defineTool({ name: "search_emails", description: "Full-text search across non-restricted emails using Postgres GIN index.", inputSchema: searchEmailsInput, execute: searchEmailsTool }),
  defineTool({ name: "get_reply_templates", description: "List active email reply templates filtered by language and category.", inputSchema: getReplyTemplatesInput, execute: getReplyTemplatesTool }),
  defineTool({ name: "get_university", description: "Get university details, contacts, and agency application counts.", inputSchema: getUniversityInput, execute: getUniversityTool }),
  defineTool({ name: "search_catalog", description: "Search active universities by country code or name.", inputSchema: searchCatalogInput, execute: searchCatalogTool }),
];
