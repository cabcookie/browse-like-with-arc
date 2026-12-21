# 2026-12-21 · ARC-143 · Chrome matches the groups open at the start of a browser session to their Spaces once, and later a group Chrome creates with a title, such as a restored one

- Decided by: coding agent (ARC-143)
- Why: storage.session is empty after a Chrome restart, so the first read of the group owners in a browser session matches each open group to the Space whose name is its title, by colour where two Spaces share a name, one group per Space and window; a marker in storage.session keeps a restart of the service worker from matching again and taking a group the user later named like a Space. A group Chrome creates with a title after the adapter started (a session restored late, a saved group reopened) is matched as it comes; a group the user makes is created without a title, so it stays the user's
- Instead of: matching every group whose title is a Space's name whenever it is read, which would take a user's own group named like a Space
- Topics: chrome, adapters, tabs, spaces
