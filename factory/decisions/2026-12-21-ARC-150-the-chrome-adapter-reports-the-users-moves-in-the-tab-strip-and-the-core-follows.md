# 2026-12-21 · ARC-150 · The Chrome adapter reports the user's moves in the tab strip, and the core follows them

- Decided by: coding agent (ARC-150)
- Why: choices 1 to 3 (ARC-137) make the tab strip a second place to act on Spaces. The adapter reports three things through optional adapter calls Firefox does not have: `ContainerAdapter.onOpened` (a Space's group is open: the core switches to it unless it is the active Space, which is also how the core's own switch comes back), `ContainerAdapter.onChanged` (a group's title or colour differs from its Space's: the core renames or recolours the Space and renames its folder; the adapter's own changes set the Space's look first, so they report nothing), and `TabAdapter.onContainerChanged` (a tab changed group: the core drops a binding whose container is no longer the tab's). The adapter waits for its own groupings before it reports, so a tab it is putting in a group is never mistaken for a move
- Instead of: comparing every group's state in the core, which would make the core know tab groups; or setting the group back to the Space's look, which choice 2 rejects
- Topics: chrome, adapters, spaces, pinned
