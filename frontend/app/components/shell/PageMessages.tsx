import type { ReactNode } from "react";
import { getMessages } from "next-intl/server";
import { pickMessages } from "@/lib/client-messages";
import { MoreMessages } from "./MoreMessages";

export async function PageMessages({
  names,
  children,
}: {
  names: readonly string[];
  children: ReactNode;
}) {
  const messages = await getMessages();
  return <MoreMessages messages={pickMessages(messages, names)}>{children}</MoreMessages>;
}
