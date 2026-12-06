import { useMessages } from "next-intl";
import type { Messages } from "@/i18n/messages";

export type ShellStrings = Messages["shell"];

export function useShellStrings(): ShellStrings {
  return useMessages().shell;
}
