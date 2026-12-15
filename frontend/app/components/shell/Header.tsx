import AccountButton, { AccountIconLink, SignInButton } from "@/app/components/account/AccountButton";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import HeaderSearch from "./HeaderSearch";
import { backendUrl } from "@/lib/backend";
import Brand from "./Brand";
import HeaderNav from "./HeaderNav";
import LocaleSwitcher from "./LocaleSwitcher";
import MoreMenu from "./MoreMenu";
import { ASK_DOCK_ID } from "@/lib/ask-site";

export default function Header() {
  return (
    <header className="sticky top-0 z-30">
      <div className="container-page">
        <div className="group/bar on-bar relative flex min-h-header items-center gap-1 sm:gap-1.5 rounded-b-[1.375rem] bg-bar py-2 pr-2.5 pl-3.5 shadow-bar xl:rounded-b-[1.625rem] xl:px-[1.125rem]">
          <Brand className="max-sm:gap-1.5 max-sm:pr-0 xl:mr-2.5" />
          <HeaderNav />
          <HeaderSearch />
          <span className="flex-1 group-has-[#ask-dock>*]/bar:hidden md:hidden" />
          <span id={ASK_DOCK_ID} className="contents sm:hidden" />
          <SearchTrigger variant="icon" className="md:hidden" />
          {backendUrl() && <AccountIconLink className="sm:hidden" />}
          <LocaleSwitcher className="hidden xl:inline-flex" />
          {backendUrl() && <AccountButton className="max-sm:hidden xl:max-2xl:hidden" />}
          {backendUrl() && <SignInButton className="max-sm:hidden" />}
          <MoreMenu />
        </div>
      </div>
    </header>
  );
}
