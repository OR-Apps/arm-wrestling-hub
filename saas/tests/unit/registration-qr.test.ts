import { it, expect } from "vitest";
import jsQR from "jsqr";
import {
  registrationUrl,
  registrationQr,
} from "../../src/domain/registration-qr";

// Decode with a different library at raster scale, including the required four-module quiet zone.
it("QR decodes to exactly the canonical registration URL", () => {
  const url = registrationUrl(
      "https://arm-wrestling-hub.onrender.com",
      "00000000-0000-4000-8000-000000000001",
    ),
    qr = registrationQr(url);
  const scale = 6,
    size = (qr.matrix.length + 8) * scale,
    data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let row = 0; row < qr.matrix.length; row++)
    for (let column = 0; column < qr.matrix.length; column++)
      if (qr.matrix[row][column])
        for (let y = 0; y < scale; y++)
          for (let x = 0; x < scale; x++) {
            const offset =
              (((row + 4) * scale + y) * size + (column + 4) * scale + x) * 4;
            data[offset] = data[offset + 1] = data[offset + 2] = 0;
          }
  expect(jsQR(data, size, size)?.data).toBe(url);
  expect(qr.svg).toContain("<svg");
  expect(() =>
    registrationUrl(
      "https://example.invalid?redirect=evil",
      "00000000-0000-4000-8000-000000000001",
    ),
  ).toThrow();
});
