// The new tab page: reports whether it got the keyboard, what was typed into
// its field, and loads favicons when the runner asks for them (?favicon=<url>).
import { report } from "./report.js";

const field = document.getElementById("field");
field.focus();
setTimeout(() => report("newtab-loaded", { hasFocus: document.hasFocus(), active: document.activeElement?.id ?? null, href: location.href }), 300);
field.addEventListener("input", () => report("newtab-typed", { value: field.value }));

const pageUrl = new URLSearchParams(location.search).get("favicon");
if (pageUrl) {
  const load = (img, src) =>
    new Promise((resolve) => {
      img.onload = () => resolve({ src, ok: true, width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve({ src, ok: false });
      img.src = src;
    });
  const pixel = async (src) => {
    const blob = await (await fetch(src)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    return { bytes: blob.size, type: blob.type, centre: [...ctx.getImageData(bitmap.width / 2, bitmap.height / 2, 1, 1).data] };
  };
  const own = `/_favicon/?pageUrl=${encodeURIComponent(pageUrl)}&size=32`;
  const unknown = `/_favicon/?pageUrl=${encodeURIComponent("http://never-visited.test/")}&size=32`;
  Promise.all([
    load(document.getElementById("favicon"), own),
    load(document.getElementById("chromefavicon"), `chrome://favicon/size/32/${pageUrl}`),
    pixel(own).catch((e) => ({ error: String(e) })),
    pixel(unknown).catch((e) => ({ error: String(e) })),
  ]).then(([extensionFavicon, chromeFavicon, ownPixels, unknownPixels]) =>
    report("favicons", { extensionFavicon, chromeFavicon, ownPixels, unknownPixels }),
  );
}
