import { describe, expect, it } from "vitest";
import { birthDateDigits, birthDateIso } from "../../src/domain/birth-date";
import {
  profileSchema,
  signUpSchema,
  profileBirthDateSchema,
} from "../../src/contracts/foundation";

// Exercise calendar boundaries and the API representation rather than matching the input component's implementation.
describe("numeric birth dates", () => {
  it("accepts optional dates on account creation and profile edits", () => {
    expect(
      signUpSchema.safeParse({
        email: "synthetic@example.invalid",
        password: "A synthetic password",
        displayName: "Synthetic",
        birthDate: "2000-02-29",
      }).success,
    ).toBe(true);
    expect(
      profileSchema.parse({ displayName: "Synthetic" }).birthDate,
    ).toBeUndefined();
    expect(
      profileSchema.parse({ displayName: "Synthetic", birthDate: "" })
        .birthDate,
    ).toBe("");
  });
  it.each(["9999-01-01", "2001-02-29", "0000-01-01", "02292000"])(
    "rejects an invalid private profile date: %s",
    (value) => {
      expect(profileBirthDateSchema.safeParse(value).success).toBe(false);
    },
  );
  it.each([
    ["07041990", "1990-07-04"],
    ["02292000", "2000-02-29"],
    ["02292024", "2024-02-29"],
    ["12311999", "1999-12-31"],
    ["", ""],
  ])("converts %s to the existing ISO representation", (digits, iso) => {
    expect(birthDateIso(digits)).toBe(iso);
    expect(birthDateDigits(iso)).toBe(digits);
  });
  it.each([
    "02291900",
    "02292023",
    "02302000",
    "04312000",
    "00011990",
    "13011990",
    "01001990",
    "01321990",
    "01010000",
    "0101199",
    "010119900",
    "01/01/1990",
    "Jan11990",
  ])("rejects an invalid or incomplete date: %s", (digits) => {
    expect(() => birthDateIso(digits)).toThrow();
  });
});
