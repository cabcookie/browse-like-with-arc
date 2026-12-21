import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Favicons as data: images in Chrome (ARC-146): a tab's favicon address
// becomes the icon Chrome's `_favicon` has for its page, read once per page
// and icon; Chrome's default globe means no icon. `fetch` stands in for the
// extension's own `_favicon` pages.
const browser = vi.hoisted(() => ({ runtime: { getURL: vi.fn() } }));

vi.mock("wxt/browser", () => ({ browser }));

const { ChromeFavicons } = await import("../../src/adapters/chrome/favicons");

/** The icon `_favicon` gives each page; a page missing here gets the globe. */
let icons: Record<string, string>;
const fetched = vi.fn();

beforeEach(() => {
  icons = { "https://example.com/": "red" };
  browser.runtime.getURL.mockImplementation((path: string) => `chrome-extension://id${path}`);
  fetched.mockReset();
  vi.stubGlobal("fetch", async (address: string) => {
    fetched(address);
    const page = new URL(address).searchParams.get("pageUrl") ?? "";
    return new Response(icons[page] ?? "globe", { headers: { "Content-Type": "image/png" } });
  });
});

afterEach(() => vi.unstubAllGlobals());

const image = (bytes: string) => `data:image/png;base64,${btoa(bytes)}`;

describe("a tab's favicon in Chrome (ARC-146)", () => {
  it("is the icon Chrome has for the page, as a data: image, asked at 32 px", async () => {
    const favicons = new ChromeFavicons();

    expect(await favicons.dataImage("https://example.com/", "https://example.com/icon.png")).toBe(image("red"));
    expect(fetched).toHaveBeenCalledWith("chrome-extension://id/_favicon/?pageUrl=https%3A%2F%2Fexample.com%2F&size=32");
  });

  it("is kept as it is when the tab's favicon is a data: image already", async () => {
    expect(await new ChromeFavicons().dataImage("https://example.com/", image("own"))).toBe(image("own"));
    expect(fetched).not.toHaveBeenCalled();
  });

  it("is none when the tab shows none, or when Chrome has only its globe for the page", async () => {
    const favicons = new ChromeFavicons();

    expect(await favicons.dataImage("https://example.com/", undefined)).toBeUndefined();
    expect(await favicons.dataImage("https://unknown.example/", "https://unknown.example/icon.png")).toBeUndefined();
  });

  it("is read once per page and icon, and again when the icon changed", async () => {
    const favicons = new ChromeFavicons();
    await favicons.dataImage("https://example.com/", "https://example.com/icon.png");
    await favicons.dataImage("https://example.com/", "https://example.com/icon.png");
    icons["https://example.com/"] = "blue";

    expect(await favicons.dataImage("https://example.com/", "https://example.com/new.png")).toBe(image("blue"));
    // The page's icon twice, and the globe once.
    expect(fetched).toHaveBeenCalledTimes(3);
  });

  it("is asked again after the globe, since Chrome may not have stored the page's icon yet", async () => {
    const favicons = new ChromeFavicons();
    expect(await favicons.dataImage("https://late.example/", "https://late.example/icon.png")).toBeUndefined();
    icons["https://late.example/"] = "green";

    expect(await favicons.dataImage("https://late.example/", "https://late.example/icon.png")).toBe(image("green"));
  });
});
