import { describe, it, expect } from "vitest";
import {
  signUpSchema,
  profileSchema,
  applicationSchema,
  organizationSchema,
  authDestination,
} from "../../src/contracts/foundation";

// Contract tests focus on identity escalation, private contact semantics and unsafe redirects.
describe("foundation boundaries", () => {
  const signup = {
    displayName: "Test athlete",
    email: "athlete@example.invalid",
    cellNumber: "+14175550123",
    password: "a-long-test-password",
  };
  it("accepts optional contact-only phone while requiring email and a strong password", () => {
    expect(signUpSchema.parse(signup).cellNumber).toBe("+14175550123");
    expect(
      signUpSchema.safeParse({ ...signup, cellNumber: undefined }).success,
    ).toBe(true);
    expect(signUpSchema.safeParse({ ...signup, cellNumber: "" }).success).toBe(
      true,
    );
    expect(
      profileSchema.safeParse({ displayName: "No phone yet", cellNumber: "" })
        .success,
    ).toBe(true);
    expect(
      signUpSchema.safeParse({ ...signup, cellNumber: "4175550123" }).success,
    ).toBe(false);
    expect(
      signUpSchema.safeParse({ ...signup, password: "short" }).success,
    ).toBe(false);
  });
  it("rejects client-provided admin authority and unknown fields", () => {
    expect(
      signUpSchema.safeParse({ ...signup, isPlatformAdmin: true }).success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({
        displayName: "Test",
        cellNumber: signup.cellNumber,
        status: "active",
      }).success,
    ).toBe(false);
    expect(
      applicationSchema.safeParse({
        organizationName: "Test org",
        description: "A test description",
        role: "owner",
      }).success,
    ).toBe(false);
  });
  it("requires a reason for privileged organization changes", () => {
    expect(
      organizationSchema.safeParse({
        name: "Test org",
        status: "suspended",
        reason: "",
      }).success,
    ).toBe(false);
  });
  it("never redirects Auth callbacks to attacker-controlled destinations", () => {
    for (const path of [
      "https://evil.invalid",
      "//evil.invalid",
      "/\\evil.invalid",
      "/admin",
      "/reset-password?next=https://evil.invalid",
      null,
    ])
      expect(authDestination(path)).toBe("/dashboard");
    expect(authDestination("/reset-password")).toBe("/reset-password");
  });
});
