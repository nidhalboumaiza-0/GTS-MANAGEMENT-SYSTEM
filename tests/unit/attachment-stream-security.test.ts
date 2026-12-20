import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { resolveAttachmentResponseHeaders } from "@/features/emails/attachment-stream";

describe("QA-001: email attachment streaming security headers", () => {
  it("allows inline rendering only for safe allowlisted MIME types with sandbox + nosniff", () => {
    const pdf = resolveAttachmentResponseHeaders("application/pdf; charset=binary", "lettre.pdf");
    expect(pdf.headers.get("Content-Type")).toBe("application/pdf");
    expect(pdf.headers.get("Content-Disposition")).toBe('inline; filename="lettre.pdf"');
    expect(pdf.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(pdf.headers.get("Content-Security-Policy")).toBe("sandbox; default-src 'none'");

    const png = resolveAttachmentResponseHeaders("image/png", "scan.png");
    expect(png.headers.get("Content-Type")).toBe("image/png");
    expect(png.headers.get("Content-Disposition")).toBe('inline; filename="scan.png"');
  });

  it("forces attachment + octet-stream for html, svg, spoofed extension, and unknown MIME types", () => {
    for (const [mime, name] of [
      ["text/html", "evil.html"],
      ["image/svg+xml", "xss.svg"],
      ["application/pdf", "spoof.html"],
      ["application/x-unknown", "blob.bin"],
      [undefined, "no-mime"],
    ] as const) {
      const res = resolveAttachmentResponseHeaders(mime, name);
      expect(res.headers.get("Content-Type")).toBe("application/octet-stream");
      expect(res.headers.get("Content-Disposition")).toMatch(/^attachment; filename="/);
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("Content-Security-Policy")).toBe("sandbox; default-src 'none'");
    }
  });
});
