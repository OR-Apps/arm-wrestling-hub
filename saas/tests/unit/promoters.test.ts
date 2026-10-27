import { it, expect } from "vitest";
import {
  safePromoterUrl,
  promoterProfileSchema,
} from "../../src/contracts/promoters";
import { promoterEmail } from "../../src/domain/promoter-email";
import { authDestination } from "../../src/contracts/foundation";

// These boundaries reject executable links, credential URLs, platform lookalikes and unsafe email markup.
it("permits genuine social URLs and rejects navigation smuggling", () => {
  expect(
    safePromoterUrl("https://www.facebook.com/groups/community", "facebook"),
  ).toBe(true);
  expect(safePromoterUrl("https://youtu.be/123", "youtube")).toBe(true);
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,unsafe",
    "https://user:password@facebook.com/test",
    "https://facebook.com.evil.invalid/",
    "https://evilfacebook.com/",
    "http://facebook.com/",
  ])
    expect(safePromoterUrl(value, "facebook")).toBe(false);
  expect(promoterProfileSchema.safeParse({ owned: true }).success).toBe(false);
});
it("escapes public fields, strips header newlines and includes an opt-out without exposing other followers", () => {
  const mail = promoterEmail({
    promoter: "Sample\r\nBcc: injected",
    kind: "announcement",
    title: "<img src=x onerror=alert(1)>",
    body: "<script>unsafe</script> & news",
    url: "http://127.0.0.1:3000/promoters/sample",
    unsubscribeUrl: "http://127.0.0.1:3000/email-preferences/example",
  });
  expect(mail.subject).not.toMatch(/[\r\n]/);
  expect(mail.html).not.toContain("<script>");
  expect(mail.html).not.toContain("<img src=x");
  expect(mail.html).toContain("&lt;script&gt;");
  expect(mail.text).toContain("Stop these updates:");
});
it("retains only known promoter login destinations", () => {
  expect(authDestination("/organizations")).toBe("/organizations");
  expect(authDestination("/promoters/ozark-mountain-arm-wrestling")).toContain(
    "/promoters/",
  );
  for (const path of [
    "/promoters/../admin",
    "/promoters/foo?next=//evil.invalid",
    "/promoters/foo/bar",
    "//promoters/foo",
  ])
    expect(authDestination(path)).toBe("/dashboard");
});
