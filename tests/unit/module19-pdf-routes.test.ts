import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockRequireUser = vi.fn();
const mockAdminRemove = vi.fn();
const mockAdminCount = vi.fn();
const mockFillStudentPdfForm = vi.fn();
const mockInspectUploadedPdf = vi.fn();

vi.mock("@/lib/auth", () => ({ requireUser: () => mockRequireUser() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => mockAdminCount(),
      }),
    }),
    storage: {
      from: () => ({
        remove: (paths: string[]) => mockAdminRemove(paths),
      }),
    },
  }),
}));
vi.mock("@/features/pdf-forms/fill-service", () => ({ fillStudentPdfForm: (args: unknown) => mockFillStudentPdfForm(args) }));
vi.mock("@/features/pdf-forms/pdf-inspect", () => ({ inspectUploadedPdf: (bytes: Uint8Array) => mockInspectUploadedPdf(bytes) }));

import { POST as fillPost } from "@/app/api/pdf-forms/fill/route";
import { POST as uploadPost } from "@/app/api/pdf-forms/upload/route";

describe("Module 19 fixes — Points 5 & 6 (PDF upload safety & multipart/stream fill)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Point 5: double-confirm on owned storage_path returns existing template without deleting it", async () => {
    const ownedRow = {
      id: "tpl-owned",
      name: "Owned Form",
      form_type: "fillable",
      page_count: 1,
      mapping: [],
      mapping_status: "ready",
      mapping_error: null,
      mapping_edited_by_human: false,
      file_hash: "a".repeat(64),
      is_active: true,
      created_by: "emp-1",
    };
    mockRequireUser.mockResolvedValue({
      user: { id: "emp-1" },
      profile: { role: "employee" },
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: ownedRow, error: null }) }),
          }),
        }),
        storage: { from: () => ({ download: vi.fn() }) },
      },
    });

    const req = new Request("http://localhost/api/pdf-forms/upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storagePath: "pdf-templates/11111111-1111-1111-1111-111111111111.pdf" }),
    });
    const res = await uploadPost(req);
    const json = (await res.json()) as { reused: boolean; template: { id: string } };
    expect(res.status).toBe(200);
    expect(json.reused).toBe(true);
    expect(json.template.id).toBe("tpl-owned");
    expect(mockAdminRemove).not.toHaveBeenCalled();
  });

  it("Point 5: rejected unreferenced upload is removed via admin client even for an employee", async () => {
    const path = "pdf-templates/22222222-2222-2222-2222-222222222222.pdf";
    mockRequireUser.mockResolvedValue({
      user: { id: "emp-2" },
      profile: { role: "employee" },
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
          }),
        }),
        storage: {
          from: () => ({
            download: async () => ({ data: new Blob([new Uint8Array([1, 2, 3])]), error: null }),
          }),
        },
      },
    });
    mockInspectUploadedPdf.mockResolvedValue({ ok: false, errorKey: "notPdf", message: "Invalid PDF" });
    mockAdminCount.mockResolvedValue({ count: 0, error: null });
    mockAdminRemove.mockResolvedValue({ data: [], error: null });

    const req = new Request("http://localhost/api/pdf-forms/upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storagePath: path }),
    });
    const res = await uploadPost(req);
    expect(res.status).toBe(400);
    expect(mockAdminRemove).toHaveBeenCalledWith([path]);
  });

  it("Point 6: fill preview returns multipart/form-data (no X-Pdf-Fill-Summary header) and download streams PDF", async () => {
    mockRequireUser.mockResolvedValue({
      user: { id: "emp-1" },
      profile: { role: "employee" },
      supabase: {},
    });
    const fakePdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
    mockFillStudentPdfForm.mockResolvedValue({
      templateId: "11111111-1111-1111-1111-111111111111",
      templateName: "Visa Form",
      filledCount: 5,
      totalQuestions: 10,
      answeredCount: 5,
      missingFields: [{ key: "q1", label: "Q1" }],
      studentToComplete: [],
      warnings: [],
      savedFormId: null,
      pdfBytes: fakePdf,
    });

    const previewReq = new Request("http://localhost/api/pdf-forms/fill", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        studentId: "22222222-2222-4222-8222-222222222222",
        templateId: "11111111-1111-4111-8111-111111111111",
        mode: "preview",
      }),
    });
    const previewRes = await fillPost(previewReq);
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers.get("X-Pdf-Fill-Summary")).toBeNull();
    expect(previewRes.headers.get("content-type")).toContain("multipart/form-data");
    const fd = await previewRes.formData();
    const summaryPart = fd.get("summary") as Blob;
    const pdfPart = fd.get("pdf") as Blob;
    const summary = JSON.parse(await summaryPart.text()) as { filledCount: number; templateName: string };
    expect(summary.filledCount).toBe(5);
    expect(summary.templateName).toBe("Visa Form");
    expect(new Uint8Array(await pdfPart.arrayBuffer())).toEqual(fakePdf);

    const dlReq = new Request("http://localhost/api/pdf-forms/fill", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        studentId: "22222222-2222-4222-8222-222222222222",
        templateId: "11111111-1111-4111-8111-111111111111",
        mode: "download",
      }),
    });
    const dlRes = await fillPost(dlReq);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("content-type")).toBe("application/pdf");
    expect(new Uint8Array(await dlRes.arrayBuffer())).toEqual(fakePdf);
  });
});
