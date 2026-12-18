import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type RlsTestContext, setupRlsContext, teardownRlsContext } from "./rls-test-helpers";

const MINI_WEBP = Buffer.from(
  "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=",
  "base64",
);

describe("Module 10B: student photo Storage & RLS policies", () => {
  let ctx: RlsTestContext;
  let emp1StudentId = "";
  let emp1PhotoPath = "";

  beforeAll(async () => {
    ctx = await setupRlsContext("photo");
    const { data, error } = await ctx.emp1.client
      .from("students")
      .insert({
        first_name: "Photo",
        last_name: "Student",
        country_id: ctx.franceId,
        level_id: ctx.licenceId,
        created_by: ctx.emp1.id,
        assigned_to: ctx.emp1.id,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(`Failed creating test student: ${error?.message}`);
    emp1StudentId = data.id;
    ctx.createdStudentIds.push(emp1StudentId);
    emp1PhotoPath = `${emp1StudentId}/photo/${crypto.randomUUID()}.webp`;
  });

  afterAll(async () => {
    await teardownRlsContext(ctx);
  });

  it("allows owner to upload WebP photo, blocks invalid paths and other employees from modifying", async () => {
    const upRes = await ctx.emp1.client.storage
      .from("student-files")
      .upload(emp1PhotoPath, MINI_WEBP, { contentType: "image/webp" });
    expect(upRes.error).toBeNull();
    ctx.createdStoragePaths.push(emp1PhotoPath);

    const { error: setErr } = await ctx.emp1.client
      .from("students")
      .update({ photo_path: emp1PhotoPath })
      .eq("id", emp1StudentId);
    expect(setErr).toBeNull();

    // Another active employee can view/sign the photo
    const emp2Read = await ctx.emp2.client.storage.from("student-files").createSignedUrl(emp1PhotoPath, 60);
    expect(emp2Read.error).toBeNull();
    expect(emp2Read.data?.signedUrl).toBeTruthy();

    // Another employee cannot overwrite, delete, or change another student's photo
    const emp2OtherPath = `${emp1StudentId}/photo/${crypto.randomUUID()}.webp`;
    const emp2Upload = await ctx.emp2.client.storage
      .from("student-files")
      .upload(emp2OtherPath, MINI_WEBP, { contentType: "image/webp" });
    expect(emp2Upload.error).not.toBeNull();

    const emp2Delete = await ctx.emp2.client.storage.from("student-files").remove([emp1PhotoPath]);
    expect(emp2Delete.data ?? []).toHaveLength(0);

    const { error: emp2DbErr } = await ctx.emp2.client
      .from("students")
      .update({ photo_path: null })
      .eq("id", emp1StudentId);
    expect(emp2DbErr).toBeNull();
    const { data: verifyRow } = await ctx.adminService
      .from("students")
      .select("photo_path")
      .eq("id", emp1StudentId)
      .single();
    expect(verifyRow?.photo_path).toBe(emp1PhotoPath);

    // Disabled staff cannot sign or upload
    const disabledRead = await ctx.disabledEmp.client.storage.from("student-files").createSignedUrl(emp1PhotoPath, 60);
    expect(disabledRead.error).not.toBeNull();

    // Invalid photo extension rejected by Storage policy
    const badExt = await ctx.emp1.client.storage
      .from("student-files")
      .upload(`${emp1StudentId}/photo/${crypto.randomUUID()}.png`, MINI_WEBP, { contentType: "image/png" });
    expect(badExt.error).not.toBeNull();
  });
});
