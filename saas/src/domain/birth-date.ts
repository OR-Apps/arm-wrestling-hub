// Keep typed US dates separate from the ISO dates used by existing private APIs and eligibility checks.
export function birthDateDigits(iso: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? iso.slice(5, 7) + iso.slice(8, 10) + iso.slice(0, 4)
    : "";
}

// Check the actual calendar without timezone parsing or JavaScript's year-0-to-99 date coercion.
export function birthDateIso(digits: string): string {
  if (digits === "") return "";
  if (!/^[0-9]{8}$/.test(digits))
    throw new Error("Enter 8 digits in MMDDYYYY format.");
  const month = Number(digits.slice(0, 2)),
    day = Number(digits.slice(2, 4)),
    year = Number(digits.slice(4));
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year === 0 || month < 1 || month > 12 || day < 1 || day > days[month - 1])
    throw new Error("Enter a real date in MMDDYYYY format.");
  return `${digits.slice(4)}-${digits.slice(0, 2)}-${digits.slice(2, 4)}`;
}
