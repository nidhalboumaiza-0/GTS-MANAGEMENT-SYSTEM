import { describe, expect, it } from "vitest";
import { sniffAllowedDocumentMime } from "@/lib/files/magic-bytes";

describe("sniffAllowedDocumentMime", () => {
  it("detects valid PDF, JPEG, and PNG magic bytes", () => {
    expect(sniffAllowedDocumentMime(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe("application/pdf");
    expect(sniffAllowedDocumentMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]))).toBe("image/jpeg");
    expect(sniffAllowedDocumentMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
  });

  it("rejects spoofed HTML, SVG, ZIP, or empty bytes", () => {
    expect(sniffAllowedDocumentMime(new TextEncoder().encode("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(sniffAllowedDocumentMime(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(sniffAllowedDocumentMime(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBeNull();
    expect(sniffAllowedDocumentMime(new Uint8Array([]))).toBeNull();
  });
});
