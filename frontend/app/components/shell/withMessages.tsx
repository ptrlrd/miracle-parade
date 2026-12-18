import type { ReactNode } from "react";
import { PageMessages } from "./PageMessages";

export function withMessages<P extends object>(
  names: readonly string[],
  Page: (props: P) => ReactNode | Promise<ReactNode>,
) {
  const Component = Page as unknown as (props: P) => ReactNode;
  return function PageWithMessages(props: P) {
    return (
      <PageMessages names={names}>
        <Component {...props} />
      </PageMessages>
    );
  };
}
