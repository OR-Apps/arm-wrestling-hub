import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";
import countries from "../../data/phone-countries.json";

// Committed labels keep server and browser markup identical; regenerate with the pinned metadata/Node script when reviewing updates.
export const phoneCountries = countries.map((item) => ({
  ...item,
  code: item.code as CountryCode,
}));

// Contact numbers are optional; supplied values become E.164, never an authentication factor or public profile field.
export function normalizeContactPhone(
  value: string,
  country: CountryCode = "US",
) {
  if (!value.trim()) return "";
  const phone = parsePhoneNumberFromString(value.trim(), {
    defaultCountry: country,
    extract: false,
  });
  if (!phone || phone.ext || !phone.isPossible())
    throw new Error(
      "Enter a complete phone number for the selected country, or leave it blank.",
    );
  return String(phone.number);
}

// Existing E.164 contacts reopen with their country and national number; new accounts start with United States (+1).
export function contactPhoneParts(value = "") {
  const phone = parsePhoneNumberFromString(value, { extract: false });
  const country = phone?.country ?? phone?.getPossibleCountries()[0];
  return {
    country: (country ?? "US") as CountryCode,
    national: country && !phone?.ext ? String(phone!.nationalNumber) : value,
  };
}
