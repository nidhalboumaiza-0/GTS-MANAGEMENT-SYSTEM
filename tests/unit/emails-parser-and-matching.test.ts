import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { InMemoryInboxClient } from "@/features/emails/imap-client";
import { matchEmailToStudent } from "@/features/emails/matching";
import { detectRestrictedEmail, parseRawEmail } from "@/features/emails/parser";

function loadFixture(name: string): string {
  return fs.readFileSync(path.join(process.cwd(), "tests", "fixtures", "emails", name), "utf-8");
}

describe("Module 14: MIME parsing, header matching, and restricted detection", () => {
  const students = [
    { id: "stu-nour", applicationEmail: "nour.apps@gmail.com", email: "nour.personal@example.com" },
    { id: "stu-karim", applicationEmail: "karim.apps@gmail.com", email: "karim.personal@example.com" },
    { id: "stu-mariem", applicationEmail: "mariem.apps@gmail.com", email: "mariem.personal@example.com" },
    { id: "stu-yassine", applicationEmail: "yassine.apps@gmail.com", email: "yassine.personal@example.com" },
  ];
  const universities = [{ id: "uni-tuberlin", emailDomains: ["tu-berlin.de"] }];
  const applications = [
    { id: "app-karim-tuberlin", studentId: "stu-karim", universityId: "uni-tuberlin", status: "submitted", appliedOn: "2026-12-01" },
  ];

  it("parses forwarded French/English/Italian/Spanish/Campus France fixtures and matches students + university applications", async () => {
    const cf = await parseRawEmail({ raw: loadFixture("01-forwarded-fr-campus-france.eml"), agencyInboxEmail: "agency-inbox@example.tn" });
    expect(cf.isRestricted).toBe(false);
    expect(matchEmailToStudent({ headerCandidates: cf.headerCandidates, sender: cf.sender, students, applications, universities })).toEqual({
      studentId: "stu-nour",
      matchedBy: "application_email:x-forwarded-for",
      applicationId: null,
    });

    const tu = await parseRawEmail({ raw: loadFixture("02-forwarded-en-acceptance.eml"), agencyInboxEmail: "agency-inbox@example.tn" });
    expect(matchEmailToStudent({ headerCandidates: tu.headerCandidates, sender: tu.sender, students, applications, universities })).toEqual({
      studentId: "stu-karim",
      matchedBy: "application_email:x-forwarded-for",
      applicationId: "app-karim-tuberlin",
    });

    const itMail = await parseRawEmail({ raw: loadFixture("03-forwarded-it-documents.eml"), agencyInboxEmail: "agency-inbox@example.tn" });
    expect(matchEmailToStudent({ headerCandidates: itMail.headerCandidates, sender: itMail.sender, students, applications, universities })).toEqual({
      studentId: "stu-mariem",
      matchedBy: "personal_email:to",
      applicationId: null,
    });

    const esMail = await parseRawEmail({ raw: loadFixture("04-forwarded-es-payment.eml"), agencyInboxEmail: "agency-inbox@example.tn" });
    expect(matchEmailToStudent({ headerCandidates: esMail.headerCandidates, sender: esMail.sender, students, applications, universities })).toEqual({
      studentId: "stu-yassine",
      matchedBy: "application_email:cc",
      applicationId: null,
    });
  });

  it("enforces application_email priority over personal email regardless of header position", () => {
    const res = matchEmailToStudent({
      headerCandidates: [
        { header: "delivered-to", emails: ["mariem.personal@example.com"] },
        { header: "x-forwarded-for", emails: [] },
        { header: "x-forwarded-to", emails: [] },
        { header: "to", emails: ["karim.apps@gmail.com"] },
        { header: "cc", emails: [] },
      ],
      sender: "admissions@tu-berlin.de",
      students,
      applications,
      universities,
    });
    expect(res).toEqual({
      studentId: "stu-karim",
      matchedBy: "application_email:to",
      applicationId: "app-karim-tuberlin",
    });
  });

  it("converts HTML-only emails to safe plain text without scripts or remote tracking images and streams PDF attachments", async () => {
    const htmlParsed = await parseRawEmail({ raw: loadFixture("06-html-only.eml"), agencyInboxEmail: "agency-inbox@example.tn" });
    expect(htmlParsed.bodyText).not.toContain("<script>");
    expect(htmlParsed.bodyText).not.toContain("tracker.invalid/open.png");
    expect(htmlParsed.bodyText).toContain("https://candidatures.sorbonne-universite.fr");

    const pdfRaw = loadFixture("07-with-pdf-attachment.eml");
    const pdfParsed = await parseRawEmail({ raw: pdfRaw, agencyInboxEmail: "agency-inbox@example.tn" });
    expect(pdfParsed.attachments).toHaveLength(1);
    expect(pdfParsed.attachments[0]).toMatchObject({ name: "admission-letter.pdf", contentType: "application/pdf" });

    const fakeInbox = new InMemoryInboxClient({ messages: [{ uid: 7, raw: pdfRaw }] });
    await fakeInbox.withReadOnlyMailbox(async (mailbox) => {
      const part = await mailbox.downloadPart(7, pdfParsed.attachments[0].part);
      expect(part).not.toBeNull();
      const chunks: Buffer[] = [];
      for await (const c of part!.content) chunks.push(Buffer.from(c));
      expect(Buffer.concat(chunks).toString("utf-8")).toContain("%PDF-1.4");
    });
  });

  it("detects restricted emails across French, English, and Arabic", async () => {
    const fixture05 = await parseRawEmail({ raw: loadFixture("05-restricted-verification-code.eml") });
    expect(fixture05.isRestricted).toBe(true);
    expect(detectRestrictedEmail({ sender: "no-reply@accounts.google.com", subject: "Code de vérification Gmail", bodyText: "Votre code : 123456" })).toBe(true);
    expect(detectRestrictedEmail({ sender: "security@uni.fr", subject: "Réinitialisation de votre mot de passe", bodyText: "Cliquez ici." })).toBe(true);
    expect(detectRestrictedEmail({ sender: "noreply@portal.tn", subject: "رمز التحقق لحسابك", bodyText: "أدخل رمز التحقق 448120" })).toBe(true);
    expect(detectRestrictedEmail({ sender: "noreply@portal.tn", subject: "إعادة تعيين كلمة المرور", bodyText: "طلب تغيير" })).toBe(true);
    expect(detectRestrictedEmail({ sender: "admissions@sorbonne.fr", subject: "Admission Master", bodyText: "Félicitations pour votre admission." })).toBe(false);
  });
});
