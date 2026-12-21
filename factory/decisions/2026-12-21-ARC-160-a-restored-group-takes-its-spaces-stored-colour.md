# 2026-12-21 · ARC-160 · A group Chrome restores takes its Space's stored colour

- Decided by: coding agent (ARC-160)
- Why: Chrome saves the session on a timer, so a group can come back with the colour Chrome gave it before the adapter's `tabGroups.update` landed (CI, PR 131). The Space's look in storage.local is the truth: the user's own recolouring in the tab strip already reached it (ARC-150). So the adapter gives a matched group the Space's colour where they differ, and the reports of the tab strip then match the Space
- Instead of: taking the restored colour into the Space, which would recolour a Space to a colour nobody chose
- Topics: chrome, spaces, restart
