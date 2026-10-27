// Spreadsheet downloads treat all user-controlled strings as literal cells, including prefixed formula payloads.
export function csvCell(value: unknown) {
  const string = String(value ?? "");
  return (
    '"' +
    (/^[\s]*[=+@\-\t\r]/.test(string) ? "'" + string : string).replaceAll(
      '"',
      '""',
    ) +
    '"'
  );
}
