import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import { PLANNER_BACKDROPS } from "@/lib/planner-backdrop";
import { PlannerBackdropPicker } from "./PlannerBackdropPicker";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], eng.planner),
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

describe("planner backdrop picker", () => {
  it("renders one named native button per option, so the keyboard works", () => {
    const options = collect(PlannerBackdropPicker({ value: "soft", onChange: () => undefined }));
    expect(options).toHaveLength(PLANNER_BACKDROPS.length);
    expect(options.every((option) => option.props.type === "button")).toBe(true);
    expect(options.map((option) => option.props.title)).toEqual(
      PLANNER_BACKDROPS.map((id) => eng.planner.backdrop[id]),
    );
  });

  it("marks exactly the selected option as pressed", () => {
    const options = collect(PlannerBackdropPicker({ value: "meadow", onChange: () => undefined }));
    const pressed = options.filter((option) => option.props["aria-pressed"] === true);
    expect(pressed).toHaveLength(1);
    expect(pressed[0].props.title).toBe("Meadow");
  });

  it("reports the chosen option", () => {
    const onChange = vi.fn();
    const options = collect(PlannerBackdropPicker({ value: "soft", onChange }));
    (options[1].props.onClick as () => void)();
    expect(onChange).toHaveBeenCalledWith("night");
  });
});
