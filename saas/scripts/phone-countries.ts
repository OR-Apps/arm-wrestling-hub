import { writeFile } from "node:fs/promises";
import { getCountries, getCountryCallingCode } from "libphonenumber-js/min";

// Generate reviewed display labels once with pinned Node: browser/OS Intl versions must not change server-rendered form markup.
const names = new Intl.DisplayNames(["en"], { type: "region" });
const countries = getCountries()
  .map((code) => ({
    code,
    name: names.of(code) ?? code,
    callingCode: getCountryCallingCode(code),
  }))
  .sort((a, b) =>
    a.code === b.code
      ? 0
      : a.code === "US"
        ? -1
        : b.code === "US"
          ? 1
          : a.name.localeCompare(b.name, "en"),
  );
await writeFile(
  new URL("../data/phone-countries.json", import.meta.url),
  JSON.stringify(countries, null, 2) + "\n",
);
