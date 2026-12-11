# 2026-12-11 · ARC-129 · In Chrome the Spaces of one profile share logins; one Chrome profile per area of life keeps logins apart

- Decided by: Carsten
- Why: Chrome has no per-tab cookie stores and no extension API for profiles; cookie swapping misses site storage, leaks into open tabs and takes seconds (`docs/spikes/chrome.md`)
- Instead of: Spaces sharing logins with nothing said about profiles (option A), or swapping cookies on each Space switch (option C)
- Topics: chrome, isolation, spaces, genesis
