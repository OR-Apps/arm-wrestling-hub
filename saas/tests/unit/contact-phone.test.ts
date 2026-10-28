import { expect, it } from "vitest";
import {
  contactPhoneParts,
  normalizeContactPhone,
  phoneCountries,
} from "../../src/domain/contact-phone";

// Exercise international prefixes and malformed contacts rather than duplicating the dropdown rendering.
it("keeps phone optional and uses the United States for new contacts", () => {
  expect(normalizeContactPhone("  ")).toBe("");
  expect(contactPhoneParts()).toEqual({ country: "US", national: "" });
  expect(phoneCountries[0]).toMatchObject({ code: "US", callingCode: "1" });
});
it("normalizes national formatting and trunk prefixes across countries", () => {
  expect(normalizeContactPhone("(417) 555-0123", "US")).toBe("+14175550123");
  expect(normalizeContactPhone("(416) 555-0123", "CA")).toBe("+14165550123");
  expect(normalizeContactPhone("07700 900123", "GB")).toBe("+447700900123");
  expect(normalizeContactPhone("0412 345 678", "AU")).toBe("+61412345678");
});
it("preserves pasted international numbers without doubling or losing prefixes", () => {
  expect(normalizeContactPhone("+44 7700 900123", "US")).toBe("+447700900123");
  expect(contactPhoneParts("+447700900123")).toEqual({
    country: "GB",
    national: "7700900123",
  });
  expect(contactPhoneParts("+80012345678").national).toBe("+80012345678");
});
it("rejects incomplete numbers, extracted prose and unsupported extensions", () => {
  for (const value of [
    "123",
    "call me at +14175550123",
    "+999123456789",
    "+14175550123 ext 2",
  ])
    expect(() => normalizeContactPhone(value)).toThrow();
});
