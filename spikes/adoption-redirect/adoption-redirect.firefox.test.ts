import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startFirefox, type Firefox } from "./harness";

// ARC-175: a link from another app whose first address sets a cookie and
// redirects opens in the active Space with that cookie, and the server gets
// the first address exactly once.
let firefox: Firefox;
let server: Server;
let origin: string;
const requests: { path: string; cookie?: string }[] = [];

beforeAll(async () => {
  server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://x").pathname;
    requests.push({ path, cookie: request.headers.cookie });
    if (path === "/start") {
      response.writeHead(302, { "Set-Cookie": "session=abc; Path=/", Location: `/page${new URL(request.url ?? "/", "http://x").search}` });
      response.end();
      return;
    }
    response.setHeader("Content-Type", "text/html");
    response.end(`<!doctype html><title>${request.headers.cookie ? "with cookie" : "no cookie"}</title>`);
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  firefox = await startFirefox({ preferences: { "extensions.background.idle.timeout": 1000 } });
});

afterAll(async () => {
  await firefox?.close();
  server?.close();
});

for (const waking of [false, true]) {
  it(`opens a page that sets a cookie and redirects in the active Space, with its cookie${waking ? ", when the link wakes the background script" : ""}`, async () => {
    requests.length = 0;
    const space = (await firefox.sendToCore({ type: "createSpace", name: waking ? "Woken" : "Work", color: "blue" })) as {
      id: string;
      containerId: string;
    };
    await firefox.switchToEmptySpace(space);
    if (waking) await firefox.waitForSuspend();

    await firefox.runPrivileged(`(() => {
      const win = Services.wm.getMostRecentWindow("navigator:browser");
      win.gBrowser.addTab(${JSON.stringify(`${origin}/start?${waking ? "woken" : "running"}`)}, {
        userContextId: 0,
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      });
      return true;
    })()`);

    const sidebar = await firefox.openSidebarPage();
    const pageTabs = () =>
      sidebar
        .evaluate<{ url: string; title: string; cookieStoreId: string; status: string }[]>("browser.tabs.query({})")
        .then((tabs) => tabs.filter((tab) => tab.url === `${origin}/page?${waking ? "woken" : "running"}`).map((tab) => `${tab.cookieStoreId} ${tab.title}`));
    await expect.poll(pageTabs, { timeout: 10_000 }).toEqual([`${space.containerId} with cookie`]);
    expect(requests.filter((r) => r.path === "/start")).toHaveLength(1);
  });
}
