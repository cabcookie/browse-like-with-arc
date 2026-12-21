# 2026-12-21 · ARC-145 · Chrome's Copy URL writes through one offscreen document, opened on the first copy and kept open, with execCommand("copy") and the clipboardWrite permission

- Decided by: coding agent (ARC-145); the `clipboardWrite` permission approved by Carsten on 2026-12-21 (ARC-157)
- Why: the build showed that `navigator.clipboard.writeText()` in the offscreen document fails with "Document is not focused" and that `execCommand("copy")` there copies only with `clipboardWrite`. Keeping the document open spares the next copies its start: the first copy took 70 ms from key to clipboard, the later ones 57 ms (median), under a real browser window on Xvfb
- Instead of: opening and closing the document for each copy, as the design first had it, and writing from the active tab's page, which `scripting` cannot reach on Chrome's own pages, the Web Store or PDFs
- Topics: chrome, adapters, copy-url, permissions
