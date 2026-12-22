import { useLocale } from "next-intl";
import { hyphenateGerman } from "@/lib/hyphenate-de";

export function Hyphenated({ children }: { children: string }) {
  return <>{useLocale() === "deu" ? hyphenateGerman(children) : children}</>;
}
