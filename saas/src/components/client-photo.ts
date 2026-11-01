"use client";

// Shared puller/club preparation crops a bounded raster. The server independently decodes and strips metadata again.
export async function photoData(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("Choose a JPG, PNG or WebP photograph smaller than 5 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 192;
    const c = canvas.getContext("2d");
    if (!c) throw Error("Your browser could not prepare this photograph.");
    const edge = Math.min(bitmap.width, bitmap.height);
    c.drawImage(
      bitmap,
      (bitmap.width - edge) / 2,
      (bitmap.height - edge) / 2,
      edge,
      edge,
      0,
      0,
      192,
      192,
    );
    for (const quality of [0.82, 0.65, 0.45]) {
      const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (data.length <= 28000) return data;
    }
    throw Error("Choose a simpler photograph.");
  } finally {
    bitmap.close();
  }
}
