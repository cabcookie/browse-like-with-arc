// The extension's storage areas: storage.local, and storage.session, which
// the browser clears when it restarts and when the extension reloads or updates.

import type { StorageAdapter } from "../../core/adapter";
import { webExtension } from "./browser";

export class SharedStorage implements StorageAdapter {
  constructor(private readonly area: "local" | "session" = "local") {}

  async get(key: string): Promise<unknown> {
    const items = await webExtension.storage[this.area].get(key);
    return items[key];
  }

  async set(key: string, value: unknown): Promise<void> {
    await webExtension.storage[this.area].set({ [key]: value });
  }

  async remove(key: string): Promise<void> {
    await webExtension.storage[this.area].remove(key);
  }
}
