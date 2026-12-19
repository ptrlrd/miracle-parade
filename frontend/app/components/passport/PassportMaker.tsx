"use client";

import { useSessionView } from "@/app/components/account/session-view";
import { AnonymousMaker } from "./AnonymousMaker";
import { ClaimOffer } from "./ClaimOffer";

export function PassportMaker() {
  const view = useSessionView();
  if (view === "pending") return <div aria-hidden className="min-h-24" />;
  if (view === "signedIn") return <ClaimOffer />;
  return <AnonymousMaker />;
}
