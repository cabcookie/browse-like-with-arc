// ARC-125 spike runner: starts the test server, runs each probe against
// Chromium with the probe extension, and writes results/<label>.json.
//
// Usage: xvfb-run -a -s "-screen 0 1600x1000x24" node run.mjs [label] [--only=isolation,keys,...]
// Needs openbox, xdotool and ImageMagick; run.mjs starts openbox itself.
// Not part of the build or the gate.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { here, sleep, startServer } from "./lib.mjs";
import isolation from "./probes/isolation.mjs";
import spaces from "./probes/spaces.mjs";
import sidebar from "./probes/sidebar.mjs";
import keys from "./probes/keys.mjs";
import pages from "./probes/pages.mjs";
import worker from "./probes/worker.mjs";
import product from "./probes/product.mjs";

const PROBES = { isolation, spaces, sidebar, keys, pages, worker, product };
const label = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "linux-xvfb";
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
const out = join(here, "results");
mkdirSync(out, { recursive: true });

// Without a window manager Chrome's window never becomes active, and the
// extension's keys do nothing (the same trap as in the ARC-6 spike).
const wm = spawn("openbox", [], { stdio: "ignore" });
await sleep(800);
const server = await startServer();
const { version } = createRequire(import.meta.url)("playwright/package.json");
const results = { label, playwright: version, startedAt: new Date().toISOString() };
for (const [name, probe] of Object.entries(PROBES)) {
  if (only.length && !only.includes(name)) continue;
  console.log(`-- ${name}`);
  // Each probe writes into its own object, so a failure keeps what came before.
  results[name] = {};
  try {
    await probe(results[name], { out, label });
  } catch (e) {
    results[name].error = String(e?.stack ?? e);
  }
  console.log(JSON.stringify(results[name], null, 1).slice(0, 3000));
  writeFileSync(join(out, `${label}${only.length ? "-" + only.join("-") : ""}.json`), JSON.stringify(results, null, 2) + "\n");
}
server.close();
wm.kill();
