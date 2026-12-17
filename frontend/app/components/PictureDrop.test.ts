import { describe, expect, it } from "vitest";
import { imagesFromPaste, takePaste } from "./PictureDrop";

function pasteOf(files: File[]) {
  const event = { defaultPrevented: false, clipboardData: { files } };
  return {
    event,
    preventDefault() {
      event.defaultPrevented = true;
    },
  };
}

describe("imagesFromPaste", () => {
  it("reads the pictures of a paste once, however many listeners see it", () => {
    const picture = new File(["x"], "shot.png", { type: "image/png" });
    const { event, preventDefault } = pasteOf([picture, new File(["y"], "note.txt", { type: "text/plain" })]);
    const taken: File[][] = [];
    for (const listener of ["the drop box", "the window"]) {
      const files = imagesFromPaste(event);
      if (files.length === 0) continue;
      preventDefault();
      taken.push(files);
      expect(listener).toBeTruthy();
    }
    expect(taken).toHaveLength(1);
    expect(taken[0]).toEqual([picture]);
  });

  it("ignores a paste with no picture", () => {
    expect(imagesFromPaste({ defaultPrevented: false, clipboardData: { files: [] } })).toEqual([]);
    expect(imagesFromPaste({ defaultPrevented: false, clipboardData: null })).toEqual([]);
  });
});

describe("takePaste", () => {
  it("claims a paste only when it hands the pictures on", () => {
    const picture = new File(["x"], "shot.png", { type: "image/png" });
    const taken: File[][] = [];
    let prevented = 0;
    expect(takePaste({ clipboardData: { files: [picture] }, preventDefault: () => (prevented += 1) }, (files) => taken.push(files))).toBe(true);
    expect([prevented, taken]).toEqual([1, [[picture]]]);
    expect(takePaste({ clipboardData: { files: [] }, preventDefault: () => (prevented += 1) }, (files) => taken.push(files))).toBe(false);
    expect(takePaste({ clipboardData: null, preventDefault: () => (prevented += 1) }, (files) => taken.push(files))).toBe(false);
    expect([prevented, taken.length]).toEqual([1, 1]);
  });

  it("lets the window listener still take a paste that no field claimed", () => {
    const event = { defaultPrevented: false, clipboardData: { files: [new File(["x"], "a.png", { type: "image/png" })] } };
    expect(imagesFromPaste(event)).toHaveLength(1);
  });
});
