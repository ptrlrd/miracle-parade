import { Suspense, type ReactNode } from "react";

import GlobalSearch from "@/app/components/search/GlobalSearch";
import BottomNav from "./BottomNav";
import Footer from "./Footer";
import Header from "./Header";
import PageCounter from "./PageCounter";
import { useShellStrings } from "./strings";

export default function AppShell({ children }: { children: ReactNode }) {
  const s = useShellStrings();
  return (
    <div className="flex min-h-dvh flex-1 flex-col pb-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom))] xl:pb-0">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-full bg-action px-4 py-2 text-sm font-extrabold text-action-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {s.skipToContent}
      </a>
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer />
      <BottomNav />
      <GlobalSearch />
      <Suspense fallback={null}>
        <PageCounter />
      </Suspense>
    </div>
  );
}
