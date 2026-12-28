import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

import { StackedTable } from "./StackedTable";

const columns = [
  { key: "from", label: "You get", type: "items" as const },
  { key: "to", label: "You pay", type: "items" as const },
];
const render = (everyAmount: boolean) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={"eng" as never} messages={eng} timeZone="UTC">
      <StackedTable
        columns={columns}
        rows={[[[{ name: "Dough" }], [{ name: "Neighbor Outfit Token", qty: 1 }]]]}
        lang="en"
        everyAmount={everyAmount}
      />
    </NextIntlClientProvider>,
  );

describe("amounts in a table", () => {
  it("writes a one-to-one rate out where every amount counts", () => {
    expect(render(true)).toContain("×1");
  });

  it("leaves a single item without an amount elsewhere", () => {
    expect(render(false)).not.toContain("×1");
  });
});
