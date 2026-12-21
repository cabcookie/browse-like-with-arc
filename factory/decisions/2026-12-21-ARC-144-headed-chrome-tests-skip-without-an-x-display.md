# 2026-12-21 · ARC-144 · The headed Chrome tests run in CI's chrome job under Xvfb and are skipped where there is no X display

- Decided by: coding agent (ARC-144)
- Why: real key presses and toolbar clicks need an X display, a window manager and xdotool. CI's `chrome` job has them on every pull request, and a plain `pnpm gates` on a machine without a display still runs every other test
- Instead of: running `pnpm gates` under `xvfb-run` everywhere, which fails on machines without Xvfb, or keeping the side panel untested
- Topics: chrome, testing, ci
