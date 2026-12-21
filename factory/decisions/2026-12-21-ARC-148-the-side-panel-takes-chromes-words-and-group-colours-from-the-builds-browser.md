# 2026-12-21 · ARC-148 · The side panel takes Chrome's login words and group colours from the build's browser

- Decided by: coding agent (ARC-148)
- Why: the design's principle 5 ("Words per browser") names `import.meta.env.BROWSER`, which the build fixes, so the Firefox build keeps its words and colours byte for byte in behaviour. The dots use CSS `light-dark()` with Chrome's light and dark group colours, so they match the chips in either scheme; the panel already sets `color-scheme: light dark`. The colour dots' tooltips keep Firefox's names (Turquoise), since the design decides no Chrome names for them
- Instead of: a browser field in the sidebar state, which would carry a build constant through the core; or one set of Chrome colours for both schemes, which would not match Chrome's dark chips
- Topics: chrome, sidebar, wording, colours
