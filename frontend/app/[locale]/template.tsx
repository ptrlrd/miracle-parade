import type { ReactNode } from "react";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";

function Loading() {
  return (
    <div aria-hidden className="min-h-svh motion-safe:animate-pulse">
      <div className="band-night">
        <div className="container-page pt-5 pb-8 sm:pt-7 sm:pb-10">
          <div className="h-10 w-64 max-w-full rounded-ctl bg-night-2 sm:h-12" />
          <div className="mt-3 h-6 w-96 max-w-full rounded-ctl bg-night-2" />
        </div>
      </div>
      <div className="container-page pt-6 sm:pt-8">
        <div className="h-72 rounded-ctl bg-panel" />
      </div>
    </div>
  );
}

export default function Template({ children }: { children: ReactNode }) {
  return <ContentBoundary fallback={<Loading />}>{children}</ContentBoundary>;
}
