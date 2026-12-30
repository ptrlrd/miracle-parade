import { Suspense, type ReactNode } from "react";
import { useMessages } from "next-intl";

import GlobalSearch from "@/app/components/search/GlobalSearch";
import { sitePages } from "@/lib/site-pages";
import { InPageLinks } from "@/app/components/ui/InPageLinks";
import BackToTop from "./BackToTop";
import BottomNav from "./BottomNav";
import Footer from "./Footer";
import { HashArrival } from "./HashArrival";
import Header from "./Header";
import PageCounter from "./PageCounter";
import { useShellStrings } from "./strings";

export default function AppShell({ children }: { children: ReactNode }) {
  const s = useShellStrings();
  const pages = sitePages(useMessages());
  return (
    <div className="flex min-h-dvh flex-1 flex-col pb-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom))] lg:pb-0">
      <a
        href="#main-content"
        className="sr-only z-skip rounded-ctl bg-action px-4 py-3 text-sm font-extrabold text-action-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {s.skipToContent}
      </a>
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer />
      <InPageLinks />
      <BackToTop />
      <BottomNav />
      <GlobalSearch pages={pages} />
      <Suspense fallback={null}>
        <PageCounter />
        <HashArrival />
      </Suspense>
    </div>
  );
}
