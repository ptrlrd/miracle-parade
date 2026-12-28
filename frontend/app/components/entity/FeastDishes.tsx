import { Link } from "@/i18n/navigation";
import type { Voice } from "@/i18n/voices";
import type { FeastPage } from "@/lib/feast-dishes";
import { localize } from "@/lib/localize";
import { Spoken } from "./Spoken";

const CHANCES = "/recipes#miracle-feast-chance";

export function FeastHow({ feast, say }: { feast: FeastPage; say: (...keys: string[]) => Voice }) {
  const how = say(feast.chef === null ? "feast.howNoLevel" : "feast.how");
  const grows = say("feast.grows");
  const compare = say("feast.compare");
  return (
    <>
      <p className="max-w-measure">
        <Spoken locale={how.locale}>
          {feast.chef === null
            ? how.t("feast.howNoLevel", { type: localize(feast.type, how.locale) })
            : how.t("feast.how", { type: localize(feast.type, how.locale), level: feast.chef })}
        </Spoken>
      </p>
      <p className="mt-3 max-w-measure">
        <Spoken locale={grows.locale}>{grows.t("feast.grows")}</Spoken>
      </p>
      <p className="mt-2">
        <Link href={CHANCES} className="link inline-flex min-h-11 items-center font-extrabold">
          <Spoken locale={compare.locale}>{compare.t("feast.compare")}</Spoken>
        </Link>
      </p>
    </>
  );
}
