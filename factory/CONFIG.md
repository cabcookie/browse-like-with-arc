# CONFIG.md

The values of this repository's factory. FACTORY.md is copied unchanged between repositories; this file is the one that changes.

| Setting                            | Value |
| ---------------------------------- | ----- |
| Owner (the source)                 | Carsten |
| Product file                       | `factory/GENESIS.md` |
| Decision log                       | `factory/decisions/`, one file per decision; read it with `pnpm decisions` (`--help` lists the options) |
| Tracker (the sink)                 | Linear, team `ARC` (arc-extensions), through the Linear connector |
| Ticket id in commits and PR titles | `ARC-<number>` |
| Initiative for the daily note      | `Arc-like extension` |
| Label for questions to the owner   | `needs-owner` |
| Coding agents in parallel          | 3 |
| A lane is free again               | when pm has reviewed the PR and hands it to the owner; a PR that waits only for the owner holds no lane |
| Expedite lanes                     | 1 |
| Base branch                        | `main` |
| Branch per ticket                  | Linear's branch name for the ticket |
| Gate command                       | `pnpm gates`, green before a PR is marked ready |
| Change fragments                   | A product-changing PR (one that touches `src/`, `public/` or `wxt.config.ts`) adds one fragment, `changes/ARC-<number>-<slug>.md`: a front matter `type:` of added, changed, fixed, removed or security, then one or two sentences for the user (`changes/README.md`). CI's `changes` check enforces it |
| Largest code or test file          | 700 lines, checked by `repo:file-size` in `pnpm gates`, which reads the limit from this row |
| Merge rule                         | Every PR opens as a draft. pm reviews it, and once its review and `pnpm gates` pass, pm marks it ready and squash-merges it without the owner. Exception: a PR that touches a path in `.github/CODEOWNERS` (`factory/GENESIS.md` and `CODEOWNERS` itself) needs the owner's approving GitHub review; pm requests it and never merges such a PR without it. Decisions GENESIS.md reserves for the owner go to the owner as `needs-owner` tickets before the work is built, not at merge time. |
| Daily note                         | Every day at 06:00 Europe/Berlin |
| pm wakes on                        | Messages from coding sessions, PR activity, the owner's queue and the daily note; no hourly tick |
| Owner's queue                      | Artifact https://claude.ai/artifact/34A4Gk1VLzHeuxYXNRBQjw, one card per item waiting for the owner: a needs-owner ticket, or a PR that needs the owner's review (merge rule) with green checks. Cards go in arrival order, the newest at the bottom; pm sets no other priority. An expedite lane on top holds only a decision that must come before more than one PR, or a PR that must merge before other PRs. Each card links to its ticket or PR and has "Erledigt" and "Kommentieren"; both reach pm as comments sent to Claude. On "Erledigt" pm takes the card off and checks the ticket or PR; if a question is left, pm answers it there and adds the card again. |
| Runtime                            | Claude Code cloud environment `arc-like-chrome-extension` |
| Browsers for tests                 | Firefox (release) at `/opt/firefox/firefox`, installed by the environment's setup script; `web-ext` on the PATH |
| Release channels                   | Alpha on every product-changing merge to `main`; beta and stable tagged by pm after the owner's approval (GENESIS.md, "Releases and website") |
| Signing secrets                    | GitHub Actions secrets `WEB_EXT_API_KEY` (AMO "JWT issuer") and `WEB_EXT_API_SECRET` (AMO "JWT secret"), read by `web-ext sign`; only the owner sets them |
| Website                            | `site/`, published to GitHub Pages on every merge |
| Language                           | English for everything durable (tickets, code, comments, docs, decisions); chat follows the owner's language (German) |
