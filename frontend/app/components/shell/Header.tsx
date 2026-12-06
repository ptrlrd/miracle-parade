import AccountButton, { SignInButton } from "@/app/components/account/AccountButton";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import ThemeToggle from "@/app/components/ThemeToggle";
import { backendUrl } from "@/lib/backend";
import Brand from "./Brand";
import HeaderNav from "./HeaderNav";
import LocaleSwitcher from "./LocaleSwitcher";
import MoreMenu from "./MoreMenu";

export default function Header() {
  return (
    <header className="sticky top-0 z-30">
      <div className="container-page">
        <div className="on-bar flex min-h-header items-center gap-1.5 rounded-b-[1.375rem] bg-bar py-2 pr-2.5 pl-3.5 shadow-bar xl:rounded-b-[1.625rem] xl:px-[1.125rem]">
          <Brand className="xl:mr-2.5" />
          <HeaderNav />
          <span className="flex-1" />
          <SearchTrigger variant="icon" />
          <LocaleSwitcher compact className="hidden xl:inline-flex" />
          <span className="hidden xl:inline-flex">
            <ThemeToggle />
          </span>
          {backendUrl() && <AccountButton />}
          {backendUrl() && <SignInButton />}
          <MoreMenu />
        </div>
      </div>
    </header>
  );
}
