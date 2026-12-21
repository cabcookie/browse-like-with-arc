import { describe, expect, it } from "vitest";
import { startCore } from "../../src/core/core";
import { SPACE_COLORS } from "../../src/core/adapter";
import { FakeAdapter } from "./fake-browser";

// The colours a user may pick for a Space (ARC-148, docs/design/chrome.md
// frame new-space): Firefox offers its eight container colours, not
// "toolbar" (choice 11); Chrome offers all nine group colours, grey being
// "toolbar". The adapter names its colours; without that, Firefox's eight hold.

describe("a Space's colour from the sidebar", () => {
  it("may be grey (toolbar) where the browser offers it", async () => {
    const adapter = new FakeAdapter();
    Object.assign(adapter.containers, { pickableColors: SPACE_COLORS });
    const core = await startCore(adapter);

    const id = await adapter.send({ type: "newSpace", name: "Errands", color: "toolbar" });
    expect(core.spaces.active()).toMatchObject({ id, color: "toolbar" });

    await adapter.send({ type: "editSpace", spaceId: id, name: "Errands", color: "blue" });
    await adapter.send({ type: "editSpace", spaceId: id, name: "Errands", color: "toolbar" });
    expect(core.spaces.active()?.color).toBe("toolbar");
  });

  it("may not be toolbar where the browser does not offer it", async () => {
    const adapter = new FakeAdapter();
    await startCore(adapter);

    expect(adapter.send({ type: "newSpace", name: "Errands", color: "toolbar" })).toBeUndefined();
  });
});
