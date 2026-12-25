export interface NeedLabelState {
  open: string | null;
  byKeyboard: boolean;
  closing: string | null;
}

export type NeedLabelEvent =
  | { type: "enter" | "leave"; id: string; pointer: string }
  | { type: "press"; id: string | null; pointer: string }
  | { type: "click" | "blur"; id: string }
  | { type: "focus"; id: string; visible: boolean }
  | { type: "scroll" | "escape" };

export const NO_LABEL: NeedLabelState = { open: null, byKeyboard: false, closing: null };

const opened = (id: string, byKeyboard = false): NeedLabelState => ({ open: id, byKeyboard, closing: null });

export function needLabelReducer(state: NeedLabelState, event: NeedLabelEvent): NeedLabelState {
  switch (event.type) {
    case "enter":
      return event.pointer === "mouse" ? opened(event.id) : state;
    case "leave":
      return event.pointer === "mouse" && state.open === event.id ? NO_LABEL : state;
    case "press":
      if (event.id === null) return NO_LABEL;
      return { ...state, closing: event.pointer !== "mouse" && state.open === event.id ? event.id : null };
    case "click":
      if (state.closing === event.id) return NO_LABEL;
      return state.open === event.id ? state : opened(event.id);
    case "focus":
      return event.visible ? opened(event.id, true) : state;
    case "blur":
      return state.open === event.id ? NO_LABEL : state;
    case "scroll":
      return state.byKeyboard ? state : NO_LABEL;
    case "escape":
      return NO_LABEL;
  }
}

export function escapeClosesLabel(
  event: Pick<KeyboardEvent, "key" | "preventDefault" | "stopPropagation">,
  state: NeedLabelState,
): boolean {
  if (event.key !== "Escape" || state.open === null) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

type Box = Pick<DOMRect, "left" | "top" | "bottom" | "width">;

const GAP = 6;
const EDGE = 4;

export function placeNeedLabel({
  list,
  picture,
  label,
  scrollTop,
}: {
  list: Box;
  picture: Box;
  label: { width: number; height: number };
  scrollTop: number;
}) {
  const center = picture.left + picture.width / 2 - list.left;
  const left = Math.max(EDGE, Math.min(center - label.width / 2, list.width - label.width));
  const above = picture.top - GAP - label.height;
  const below = above < scrollTop + EDGE;
  return {
    left,
    top: (below ? picture.bottom + GAP : above) - list.top,
    pointer: center - left,
    below,
  };
}
