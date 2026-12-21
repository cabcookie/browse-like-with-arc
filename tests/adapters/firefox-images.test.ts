import { afterEach, describe, expect, it, vi } from "vitest";
import { SharedImages } from "../../src/adapters/shared/images";

// ARC-71: the Firefox adapter scales a favicon down only from a data: image
// the tab already holds, so it never loads anything from the web.
const images: { src: string }[] = [];

class FakeImage {
  src = "";
  naturalWidth = 192;
  naturalHeight = 192;
  constructor() {
    images.push(this);
  }
  decode(): Promise<void> {
    return this.src.startsWith("data:image/") ? Promise.resolve() : Promise.reject(new Error("not decodable"));
  }
}

afterEach(() => {
  images.length = 0;
  vi.unstubAllGlobals();
});

describe("Firefox's scaling of a favicon", () => {
  it("never loads an image from a web address", async () => {
    vi.stubGlobal("Image", FakeImage);

    expect(await new SharedImages().scaleDown("https://docs.example/icon.png", 32)).toBeUndefined();
    expect(images).toEqual([]);
  });

  it("gives nothing for an image it cannot decode", async () => {
    vi.stubGlobal(
      "Image",
      class extends FakeImage {
        override decode() {
          return Promise.reject(new Error("broken"));
        }
      },
    );

    expect(await new SharedImages().scaleDown("data:image/png;base64,YnJva2Vu", 32)).toBeUndefined();
  });
});
