import qrcode from "qrcode-generator";

// Only a trusted origin and immutable public event ID form the QR payload; no third-party QR service sees it.
export function registrationUrl(origin: string, eventId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(eventId))
    throw new Error("Invalid tournament identifier.");
  const site = new URL(origin);
  if (
    site.username ||
    site.password ||
    site.search ||
    site.hash ||
    site.pathname !== "/"
  )
    throw new Error("Use a configured site origin.");
  return new URL(`/t/${eventId}/register`, site).toString();
}
export function registrationQr(url: string) {
  const code = qrcode(0, "M");
  code.addData(url, "Byte");
  code.make();
  const count = code.getModuleCount();
  const matrix = Array.from({ length: count }, (_, row) =>
    Array.from({ length: count }, (_, column) => code.isDark(row, column)),
  );
  return {
    url,
    matrix,
    svg: code.createSvgTag({ cellSize: 8, margin: 32, scalable: true }),
  };
}
