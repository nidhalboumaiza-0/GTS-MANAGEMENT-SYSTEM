import { describe, expect, it } from "vitest";
import { categorizeDocumentCode } from "@/features/student-portal/document-categories";

describe("categorizeDocumentCode", () => {
  it("groups personal identity and civil documents together", () => {
    expect(categorizeDocumentCode("id_card")).toBe("personal");
    expect(categorizeDocumentCode("passport")).toBe("personal");
    expect(categorizeDocumentCode("birth_certificate")).toBe("personal");
    expect(categorizeDocumentCode("id_photo")).toBe("personal");
    expect(categorizeDocumentCode("parental_consent")).toBe("personal");
  });

  it("groups baccalaureate documents together", () => {
    expect(categorizeDocumentCode("baccalaureate")).toBe("baccalaureate");
    expect(categorizeDocumentCode("baccalaureate_transcript")).toBe("baccalaureate");
  });

  it("groups licence documents together", () => {
    expect(categorizeDocumentCode("licence_diploma")).toBe("licence");
    expect(categorizeDocumentCode("licence_transcript")).toBe("licence");
  });

  it("groups engineering documents together", () => {
    expect(categorizeDocumentCode("engineering_diploma")).toBe("engineering");
    expect(categorizeDocumentCode("engineering_transcript")).toBe("engineering");
  });

  it("groups master, academic, visa, and unknown custom documents properly", () => {
    expect(categorizeDocumentCode("master_diploma")).toBe("master");
    expect(categorizeDocumentCode("master_transcript")).toBe("master");
    expect(categorizeDocumentCode("cv")).toBe("academic");
    expect(categorizeDocumentCode("motivation_letter")).toBe("academic");
    expect(categorizeDocumentCode("visa_application_form")).toBe("visa");
    expect(categorizeDocumentCode("health_insurance")).toBe("visa");
    expect(categorizeDocumentCode("custom_agency_doc")).toBe("other");
  });
});
