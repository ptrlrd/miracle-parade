import { Suspense } from "react";
import { AccountIconLink, SignInButton } from "@/app/components/account/AccountButton";
import { NotificationBell } from "@/app/components/blueprints/NotificationBell";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { backendUrl } from "@/lib/backend";
import Brand from "./Brand";
import HeaderNav from "./HeaderNav";
import LocaleSwitcher from "./LocaleSwitcher";
import MoreMenu from "./MoreMenu";

export default function Header() {
  return (
    <header className="band-night sticky top-0 z-30 max-w-dvw border-b border-night-line">
      <div className="container-page">
        <div className="group/bar relative flex min-h-header items-center gap-1 py-1.5 sm:gap-1.5 lg:min-h-16">
          <Brand className="xl:mr-4 max-sm:pr-0" />
          <HeaderNav />
          <div className="flex min-w-0 flex-1 justify-center px-2 max-md:hidden">
            <SearchTrigger variant="bar" large className="flex w-full max-w-[34rem]" />
          </div>
          <span className="flex-1 md:hidden" />
          <SearchTrigger variant="icon" className="md:hidden" />
          {backendUrl() && <AccountIconLink className="sm:hidden" />}
          {backendUrl() && <NotificationBell />}
          <Suspense fallback={null}>
            <LocaleSwitcher className="hidden xl:inline-flex" />
          </Suspense>
          {backendUrl() && <SignInButton className="max-sm:hidden" />}
          <MoreMenu />
        </div>
      </div>
    </header>
  );
}
