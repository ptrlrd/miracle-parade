import type { ComponentProps } from "react";
import { useLocale } from "next-intl";
import { createNavigation } from "next-intl/navigation";
import { isPrivatePath } from "@/lib/private-paths";
import { routing } from "./routing";

const navigation = createNavigation(routing);

export const { redirect, permanentRedirect, usePathname, useRouter, getPathname } = navigation;

type LinkProps = ComponentProps<typeof navigation.Link>;
type PathnameHref = Parameters<typeof getPathname>[0]["href"];

const ROUTER_PROPS: ReadonlySet<string> = new Set(["href", "locale", "prefetch", "replace", "scroll", "onNavigate"]);

function leadsToPrivatePage({ href }: LinkProps): boolean {
  const path = typeof href === "string" ? href : (href.pathname ?? "");
  return isPrivatePath(path.split(/[?#]/)[0]);
}

function NewDocumentLink(props: LinkProps) {
  const current = useLocale();
  const forAnchor = Object.fromEntries(Object.entries(props).filter(([name]) => !ROUTER_PROPS.has(name)));
  const href = getPathname({ href: props.href as PathnameHref, locale: props.locale ?? current });
  return <a {...forAnchor} href={href} />;
}

export function Link(props: LinkProps) {
  if (leadsToPrivatePage(props)) return <NewDocumentLink {...props} />;
  return <navigation.Link prefetch={false} {...props} />;
}
