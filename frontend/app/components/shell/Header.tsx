import AccountButton, { AccountIconLink, SignInButton } from "@/app/components/account/AccountButton";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { backendUrl } from "@/lib/backend";
import Brand from "./Brand";
import HeaderNav from "./HeaderNav";
import LocaleSwitcher from "./LocaleSwitcher";
import MoreMenu from "./MoreMenu";

export default function Header() {
  return (
    <header className="sticky top-0 z-30">
      <div className="container-page">
        <div className="on-bar relative flex min-h-header items-center gap-1.5 rounded-b-[1.375rem] bg-bar py-2 pr-2.5 pl-3.5 shadow-bar xl:rounded-b-[1.625rem] xl:px-[1.125rem]">
          <Brand className="xl:mr-2.5" />
          <HeaderNav />
          <div className="flex min-w-0 flex-1 justify-center px-2 max-md:hidden">
            <SearchTrigger variant="bar" large className="flex w-full max-w-[34rem]" />
          </div>
          <span className="flex-1 md:hidden" />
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
