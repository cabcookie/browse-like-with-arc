// Question 1: what can keep one Space's logins apart from another's in Chrome?
// Profiles (is there an API?), incognito (how many cookie stores?), and
// swapping cookies on a Space switch (what does it cost, what does it miss?).
import { OTHER_ORIGIN, ORIGIN, launch, median, sleep, time } from "../lib.mjs";

/** Opens `url` in a new page of the context and returns what /whoami saw. */
const whoami = async (page) => {
  await page.goto(`${ORIGIN}/whoami`);
  return page.evaluate(() => window.who);
};

export default async (r) => {
  const chrome = await launch();
  try {
    // 1a. Profiles: no extension API names them. List what the worker sees.
    r.namespaces = await chrome.bg(() => Object.keys(chrome).sort());
    r.profileApi = r.namespaces.filter((n) => /profile|identity|account|persona/i.test(n));

    // 1b. One profile shares one cookie store between all its normal tabs.
    const spaceA = await chrome.context.newPage();
    await spaceA.goto(`${ORIGIN}/login?user=alice`);
    const spaceB = await chrome.context.newPage();
    r.sharedStore = { stores: await chrome.bg(() => chrome.cookies.getAllCookieStores()), tabB: await whoami(spaceB) };

    // 1c. Incognito: without the user's "Allow in incognito", the extension
    // cannot open an incognito window at all.
    r.incognitoNotAllowed = await chrome.bg(() =>
      chrome.windows.create({ incognito: true, url: "about:blank" }).then(
        (w) => ({ ok: true, window: w && { incognito: w.incognito } }),
        (e) => ({ ok: false, error: String(e.message) }),
      ),
    );
    r.isAllowedIncognitoAccess = await chrome.bg(() => chrome.extension.isAllowedIncognitoAccess());

    // 1d. Cost of swapping the cookie jar on a Space switch: save all cookies
    // of the leaving Space, remove them, set the arriving Space's cookies.
    r.cookieSwap = [];
    for (const count of [100, 1000, 3000]) {
      const runs = await chrome.bg(async (n) => {
        const domains = Array.from({ length: 50 }, (_, i) => `site${i}.test`);
        const jar = (space) =>
          Array.from({ length: n }, (_, i) => ({
            url: `https://${domains[i % domains.length]}/`,
            name: `c${i}`,
            value: `${space}-${i}-${"x".repeat(40)}`,
            secure: true,
            sameSite: "lax",
            expirationDate: Date.now() / 1000 + 86400,
          }));
        const setAll = (cookies) => Promise.all(cookies.map((c) => chrome.cookies.set(c)));
        const removeAll = (cookies) =>
          Promise.all(cookies.map((c) => chrome.cookies.remove({ url: `https://${c.domain.replace(/^\./, "")}${c.path}`, name: c.name, storeId: c.storeId })));
        await setAll(jar("A"));
        const switches = [];
        let away = jar("B");
        for (let i = 0; i < 5; i++) {
          const t0 = performance.now();
          const leaving = (await chrome.cookies.getAll({})).filter((c) => c.domain.endsWith(".test"));
          const t1 = performance.now();
          await removeAll(leaving);
          const t2 = performance.now();
          await setAll(away);
          const t3 = performance.now();
          away = leaving.map(({ domain, path, name, value, secure, sameSite, expirationDate }) => ({
            url: `https://${domain.replace(/^\./, "")}${path}`, name, value, secure, sameSite, expirationDate,
          }));
          switches.push({ read: t1 - t0, remove: t2 - t1, set: t3 - t2, total: t3 - t0 });
        }
        await removeAll((await chrome.cookies.getAll({})).filter((c) => c.domain.endsWith(".test")));
        return switches;
      }, count);
      const pick = (k) => Math.round(median(runs.map((x) => x[k])));
      r.cookieSwap.push({ cookies: count, medianMs: { read: pick("read"), remove: pick("remove"), set: pick("set"), total: pick("total") } });
    }

    // 1e. What a cookie swap misses: storage the cookies API cannot read.
    // Swap alice's cookie away, then look at the site again.
    await chrome.bg(async (origin) => {
      const leaving = await chrome.cookies.getAll({ url: origin });
      await Promise.all(leaving.map((c) => chrome.cookies.remove({ url: origin, name: c.name })));
    }, ORIGIN);
    r.afterCookieSwap = await whoami(spaceB);
    // browsingData can clear localStorage per origin, but nothing can save and restore it.
    const cleared = await time(() =>
      chrome.bg((origin) => chrome.browsingData.remove({ origins: [origin] }, { localStorage: true, indexedDB: true, cacheStorage: true, serviceWorkers: true }), ORIGIN),
    );
    r.afterBrowsingDataRemove = { ms: cleared.ms, who: await whoami(spaceB) };

    // 1f. A tab of another Space open at the same time sees the arriving
    // Space's login: the swap is per profile, not per tab.
    await spaceA.goto(`${ORIGIN}/login?user=alice`);
    await chrome.bg(async (origin) => {
      await chrome.cookies.set({ url: origin, name: "session", value: "bob" });
    }, ORIGIN);
    r.liveTabOfOtherSpace = await whoami(spaceA);
    // Two sites stay apart only by origin, as in any browser.
    const other = await chrome.context.newPage();
    await other.goto(`${OTHER_ORIGIN}/whoami`);
    r.otherOrigin = await other.evaluate(() => window.who);
  } finally {
    await chrome.close();
  }

  // 1g. Incognito with the user's permission. The runner sets "Allow in
  // incognito" the way chrome://extensions does (developerPrivate), which a
  // shipped extension cannot do itself. In "split" mode the normal worker
  // gets null for an incognito window it creates; in "spanning" mode one
  // worker sees both. Two incognito windows are then compared.
  for (const mode of ["split", "spanning"]) {
    const allowed = await launch({ patch: (m) => ({ ...m, incognito: mode }) });
    try {
      const page = await allowed.context.newPage();
      await page.goto("chrome://extensions/");
      // Chrome for Testing disables an extension loaded from the command line
      // when it reloads, unless developer mode is on.
      await page.evaluate(() => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }));
      const set = await page.evaluate(
        (id) => chrome.developerPrivate.updateExtensionConfiguration({ extensionId: id, incognitoAccess: true }).then(() => "set", (e) => String(e)),
        allowed.extensionId,
      );
      await sleep(2000); // the extension reloads
      r[`incognito-${mode}`] = { allowIncognitoByUser: set, ...(await allowed.bg(async (origin) => {
        const wait = (ms) => new Promise((res) => setTimeout(res, ms));
        const one = await chrome.windows.create({ incognito: true, url: `${origin}/login?user=carol` });
        await wait(1500);
        const two = await chrome.windows.create({ incognito: true, url: `${origin}/whoami` });
        await wait(1500);
        const result = {
          windowsSeen: [one && one.incognito, two && two.incognito],
          isAllowedIncognitoAccess: await chrome.extension.isAllowedIncognitoAccess(),
          stores: (await chrome.cookies.getAllCookieStores()).map((s) => ({ id: s.id, tabs: s.tabIds.length })),
        };
        if (two) {
          const [{ result: who }] = await chrome.scripting.executeScript({ target: { tabId: two.tabs[0].id }, world: "MAIN", func: () => window.who });
          result.secondIncognitoWindowSees = who;
          result.incognitoStoreCookies = (await chrome.cookies.getAll({ url: origin, storeId: "1" })).map((c) => `${c.name}=${c.value}`);
        }
        return result;
      }, ORIGIN)) };
    } finally {
      await allowed.close();
    }
  }
  return r;
};
