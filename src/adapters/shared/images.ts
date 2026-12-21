// Images the background script decodes and draws itself (ARC-71). Only data:
// images reach it, so nothing is fetched (principles 2 and 3): an <img>
// decodes the image, PNG, ICO and SVG alike (createImageBitmap cannot decode
// SVG in Firefox), and an OffscreenCanvas draws it at the new size.

import type { ImageAdapter } from "../../core/adapter";

export class SharedImages implements ImageAdapter {
  async scaleDown(url: string, size: number): Promise<string | undefined> {
    if (!url.startsWith("data:image/")) return undefined;
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      // An SVG without width and height has no natural size: it fills the square.
      const width = image.naturalWidth || size;
      const height = image.naturalHeight || size;
      const scale = Math.min(size / width, size / height);
      const canvas = new OffscreenCanvas(size, size);
      const context = canvas.getContext("2d");
      if (!context) return undefined;
      context.imageSmoothingQuality = "high";
      const drawnWidth = width * scale;
      const drawnHeight = height * scale;
      context.drawImage(image, (size - drawnWidth) / 2, (size - drawnHeight) / 2, drawnWidth, drawnHeight);
      return dataUrl(await canvas.convertToBlob({ type: "image/png" }));
    } catch {
      return undefined;
    }
  }
}

async function dataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type};base64,${btoa(binary)}`;
}
