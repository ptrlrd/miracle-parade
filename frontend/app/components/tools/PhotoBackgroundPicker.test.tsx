import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import { PHOTO_BACKGROUNDS } from "@/lib/passport-backgrounds";
import { PhotoBackgroundPicker } from "./PhotoBackgroundPicker";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], eng.marketBoard.card.booth),
}));

type Props = { children?: ReactNode; [key: string]: unknown };

function collect(node: ReactNode, found: ReactElement<Props>[] = []): ReactElement<Props>[] {
  if (Array.isArray(node)) node.forEach((child) => collect(child, found));
  else if (node && typeof node === "object" && "props" in node) {
    const element = node as ReactElement<Props>;
    if (element.type === "button") found.push(element);
    collect(element.props.children, found);
  }
  return found;
}

describe("photo background picker", () => {
  it("renders one named option per background", () => {
    const options = collect(PhotoBackgroundPicker({ value: "sky", onChange: () => undefined }));
    expect(options).toHaveLength(PHOTO_BACKGROUNDS.length);
    expect(options.map((option) => option.props.title)).toContain("Starry night");
  });

  it("exposes the selected option to assistive tech", () => {
    const options = collect(PhotoBackgroundPicker({ value: "dawn", onChange: () => undefined }));
    const pressed = options.filter((option) => option.props["aria-pressed"] === true);
    expect(pressed).toHaveLength(1);
    expect(pressed[0].props.title).toBe("Dawn");
  });

  it("reports the chosen background", () => {
    const onChange = vi.fn();
    const options = collect(PhotoBackgroundPicker({ value: "sky", onChange }));
    (options[5].props.onClick as () => void)();
    expect(onChange).toHaveBeenCalledWith(PHOTO_BACKGROUNDS[5].id);
  });
});
