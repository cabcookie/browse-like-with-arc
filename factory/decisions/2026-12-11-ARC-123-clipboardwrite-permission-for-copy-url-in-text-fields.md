# 2026-12-11 · ARC-123 · The extension asks for the clipboardWrite permission, so Copy URL works in text fields on every supported Firefox

- Decided by: Carsten, 2026-12-11 (ARC-127)
- Why: Firefox ESR 140 refuses a clipboard write without user activation after a key with modifiers, both in the page and in the background script after the page script's message, so Copy URL in text fields needs `clipboardWrite`; Firefox names it "Input data to the clipboard" at install and asks once on the update that adds it
- Instead of: taking Copy URL's key on macOS only and writing from the page without the permission (ARC-127 option B), which leaves Copy URL broken in text fields on macOS with Firefox ESR 140
- Topics: permissions, copy-url, keyboard
