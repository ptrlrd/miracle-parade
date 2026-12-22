"use client";

import { ServerErrorView } from "@/app/components/shell/ServerErrorView";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <ServerErrorView retry={retry} />;
}
