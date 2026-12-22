"use client";

import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Check, Minus, Plus, Undo2 } from "lucide-react";
import { StarseaCallPicker, type PoolPick } from "@/app/components/tools/StarseaCallPicker";
import { savePoolPref, usePoolPref } from "@/app/components/tools/starsea-call-pool-pref";
import { useServer } from "@/app/components/server/server-store";
import { OddsPanel, RateMark } from "@/app/components/tools/StarseaCallOdds";
import { roundButtonClasses, useAddressState } from "@/app/components/tools/calculator-parts";
import { changeLog, setHeld, useTracker } from "@/app/components/tools/starsea-call-store";
import {
  Button,
  LeafHeading,
  RuledList,
  RuledRow,
  TextInput,
  UnknownSlip,
  buttonClasses,
} from "@/app/components/ui";
import { InfoDialog } from "@/app/components/ui/InfoDialog";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { bannerEnd, type Banner } from "@/lib/banners";
import { cn } from "@/lib/cn";
import {
  EMPTY_LOG,
  GUARANTEED_PAYOUT,
  GUARANTEE_CALLS,
  MAX_CALLS,
  MAX_HELD,
  addCalls,
  clearCalls,
  collectionSummary,
  payoutPlan,
  poolBanner,
  readPoolChoice,
  setSince,
  toggleKey,
  undoCalls,
  untilGuarantee,
  writePoolChoice,
  type CallCosts,
  type CallLog,
  type CallPool,
} from "@/lib/starsea-call";
import { formatRate } from "@/lib/starsea-odds";

const STEPS = [1, 10] as const;

function subscribeMinute(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(timer);
}

const currentMinute = () => Math.floor(Date.now() / 60_000);
const serverNull = () => null;

function PoolEnd({ banner }: { banner: Banner | undefined }) {
  const t = useTranslations("starseaCall");
  const locale = useLocale() as Locale;
  const server = useServer();
  const minute = useSyncExternalStore(subscribeMinute, currentMinute, serverNull);
  const line = "flex min-h-7 items-center text-small";

  if (!banner) return <p className={cn(line, "text-muted")}>{t("noEnd")}</p>;
  if (minute === null) return <p className={cn(line, "text-muted")}>{t("endLoading")}</p>;
  const now = minute * 60_000;
  const end = bannerEnd(banner, server);
  const date = new Intl.DateTimeFormat(HTML_LANG[locale], { month: "short", day: "numeric", timeZone: "America/Los_Angeles" }).format(
    new Date(end),
  );
  if (end <= now) return <p className={cn(line, "font-bold")}>{t("ended", { date })}</p>;
  const hours = Math.floor((end - now) / 3_600_000);
  const left =
    hours >= 48
      ? t("daysLeft", { count: Math.floor(hours / 24) })
      : hours >= 1
        ? t("hoursLeft", { count: hours })
        : t("soon");
  return (
    <p className={line}>
      <span className={cn(hours < 72 && "rounded-tag bg-tag-warning px-2 font-bold text-tag-warning-ink")}>
        {t("ends", { date, left })}
      </span>
    </p>
  );
}

function TickRow({
  checked,
  onToggle,
  name,
  detail,
  aside,
  icon,
}: {
  checked: boolean;
  onToggle: () => void;
  name: string;
  detail: string;
  aside: React.ReactNode;
  icon?: string;
}) {
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={onToggle}
        className={cn(
          "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-ctl border-2 px-3 py-2 text-left transition-colors duration-150",
          checked ? "border-action-press bg-action/25" : "border-line bg-paper hover:border-line-strong",
        )}
      >
        <span
          className={cn(
            "flex size-7 flex-none items-center justify-center rounded-ctl border-2",
            checked ? "border-action-press bg-action text-action-ink" : "border-line-strong bg-paper",
          )}
        >
          {checked && <Check className="size-4" strokeWidth={3.2} aria-hidden />}
        </span>
        {icon && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={icon} alt="" loading="lazy" decoding="async" className="size-10 flex-none rounded-tag object-contain" />
        )}
        <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
          <span className="min-w-0 flex-1">
            <span className="block leading-tight font-bold">{name}</span>
            <span className="block text-fine text-muted">{detail}</span>
          </span>
          <span className="text-small font-extrabold tabular-nums sm:flex-none sm:text-right">{aside}</span>
        </span>
      </button>
    </li>
  );
}

function pieceName(name: string, amount: number): string {
  return amount > 1 ? `${name} ×${amount}` : name;
}

const COLLAPSED_EXCHANGE = 8;

function PayoutPlanner({
  pool,
  log,
  held,
  sproutsEach,
  sprout,
  openLink,
}: {
  pool: CallPool;
  log: CallLog;
  held: number;
  sproutsEach: number | null;
  sprout: string;
  openLink: ReactNode;
}) {
  const t = useTranslations("starseaCall");
  const format = useSiteFormatter();
  const uid = useId();
  const [expanded, setExpanded] = useState(false);
  const plan = payoutPlan(pool, held, log.want);
  const longer = pool.exchange.length > COLLAPSED_EXCHANGE;
  const shown = expanded
    ? pool.exchange
    : pool.exchange.filter((item, at) => at < COLLAPSED_EXCHANGE || log.want.includes(item.key));
  const amount = (value: number) => t("amount", { amount: format.number(value), currency: pool.currency });

  return (
    <section id="pieces" className="panel flex scroll-mt-26 flex-col gap-3" aria-labelledby={`${uid}-title`}>
      <div>
        <LeafHeading id={`${uid}-title`} title={t("saving")} className="mb-1" />
        <p className="text-small text-muted">{t("pick", { currency: pool.currency })}</p>
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-extrabold">{t("held", { currency: pool.currency })}</span>
        <TextInput
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0"
          value={held === 0 ? "" : String(held)}
          onChange={(event) => {
            const typed = event.target.value.replace(/\D/g, "").slice(0, String(MAX_HELD).length);
            setHeld(pool.currencyKey, Number(typed));
          }}
          className="max-w-44 font-extrabold tabular-nums"
        />
        <span className="text-fine text-muted">{t("heldShared", { currency: pool.currency })}</span>
      </label>
      {pool.exchange.length === 0 ? (
        <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("noExchange")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {shown.map((item) => (
            <TickRow
              key={item.key}
              checked={log.want.includes(item.key)}
              onToggle={() =>
                changeLog(pool.id, (current) => ({ ...current, want: toggleKey(current.want, item.key) }))
              }
              name={pieceName(item.name, item.amount)}
              icon={item.icon}
              detail={item.quality}
              aside={amount(item.price)}
            />
          ))}
        </ul>
      )}
      {longer && (
        <Button variant="secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="self-start">
          {expanded ? t("showFewerPieces") : t("showAllPieces", { count: pool.exchange.length })}
        </Button>
      )}
      <div aria-live="polite" className="flex flex-col gap-2">
        <RuledList>
          <RuledRow label={t("picked", { count: plan.picked })}>{amount(plan.cost)}</RuledRow>
          <RuledRow label={t("stillNeeded")}>{amount(plan.need)}</RuledRow>
          {plan.calls !== null && plan.picked > 0 && (
            <RuledRow label={t("estimate")}>
              <span className="font-display text-lead font-extrabold">
                {t("estimateCalls", { count: plan.calls })}
              </span>
            </RuledRow>
          )}
          {plan.calls !== null && plan.calls > 0 && sproutsEach !== null && (
            <RuledRow label={t("estimateWorth")}>
              {t("amount", { amount: format.number(plan.calls * sproutsEach), currency: sprout })}
            </RuledRow>
          )}
        </RuledList>
        {plan.picked > 0 && plan.need === 0 && (
          <p className="rounded-ctl bg-tag-positive px-3 py-2 text-small font-bold text-tag-positive-ink">
            {t("enough", { currency: pool.currency })}
          </p>
        )}
        {pool.averagePayout === null ? (
          <p className="rounded-ctl bg-note px-3 py-2 text-small font-bold">{t("noOdds")}</p>
        ) : (
          <p className="rounded-ctl bg-note px-3 py-2 text-small">
            {t("averageNote", {
              average: format.number(pool.averagePayout, { maximumFractionDigits: 1 }),
              currency: pool.currency,
              calls: GUARANTEE_CALLS,
            })}
          </p>
        )}
      </div>
      {openLink}
    </section>
  );
}

function PieceTile({
  owned,
  onToggle,
  name,
  icon,
  detail,
  aside,
  rate,
  hidden,
}: {
  owned: boolean;
  onToggle: () => void;
  name: string;
  icon: string | undefined;
  detail: string;
  aside: React.ReactNode;
  rate: React.ReactNode;
  hidden: boolean;
}) {
  return (
    <li className={cn("min-w-0", hidden && "max-sm:hidden")}>
      <button
        type="button"
        aria-pressed={owned}
        onClick={onToggle}
        className={cn(
          "relative flex size-full min-h-[10rem] cursor-pointer flex-col items-center gap-1 rounded-ctl border-2 px-1.5 pt-2 pb-1.5 text-center transition-colors duration-150",
          owned ? "border-pick bg-pick text-pick-ink" : "border-line bg-paper hover:border-line-strong",
        )}
      >
        {owned && (
          <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-tag bg-pick-ink text-pick">
            <Check className="size-3.5" strokeWidth={3.4} aria-hidden />
          </span>
        )}
        <span className="flex size-14 flex-none items-center justify-center overflow-hidden rounded-tile bg-tile">
          {icon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={icon} alt="" loading="lazy" decoding="async" className="size-full object-contain" />
          )}
        </span>
        <span className="text-fine leading-tight font-bold [overflow-wrap:anywhere]">{name}</span>
        {rate && <span className="text-micro leading-tight font-extrabold tabular-nums">{rate}</span>}
        <span className={cn("text-micro leading-tight", owned ? "text-pick-ink" : "text-muted")}>{detail}</span>
        <span className="mt-auto text-micro font-extrabold tabular-nums">{aside}</span>
      </button>
    </li>
  );
}

const COLLAPSED_PIECES = 6;

function Collection({ pool, log, openLink }: { pool: CallPool; log: CallLog; openLink: ReactNode }) {
  const t = useTranslations("starseaCall");
  const format = useSiteFormatter();
  const uid = useId();
  const [expanded, setExpanded] = useState(false);
  const summary = collectionSummary(pool, log.owned);
  const amount = (value: number) => t("amount", { amount: format.number(value), currency: pool.currency });
  const longer = pool.pieces.length > COLLAPSED_PIECES;
  const pieceKeys = new Set(pool.pieces.map((piece) => piece.key));
  const extras = pool.exchange.filter((item) => !pieceKeys.has(item.key));

  return (
    <section
      id="pieces"
      className="panel flex scroll-mt-26 flex-col gap-3 lg:h-0 lg:min-h-full"
      aria-labelledby={`${uid}-title`}
    >
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <LeafHeading id={`${uid}-title`} title={t("collection")} className="mb-1" />
          <p className="text-small font-extrabold tabular-nums">
            {t("ownedCount", { owned: summary.owned, total: pool.pieces.length })}
          </p>
        </div>
        <p className="text-small text-muted">{t("tickHint", { currency: pool.currency })}</p>
      </div>
      <div aria-live="polite" className="flex flex-col gap-1">
        {summary.missing.length === 0 ? (
          <p className="rounded-ctl bg-tag-positive px-3 py-2 text-small font-bold text-tag-positive-ink">
            {t("complete", { currency: pool.currency })}
          </p>
        ) : (
          <p className="text-small">
            <span className="font-display text-lead font-extrabold">{t("missing", { count: summary.missing.length })}</span>
            {" · "}
            {t("missingCost", { price: amount(summary.cost) })}
          </p>
        )}
        {summary.unpriced > 0 && (
          <p className="text-fine text-muted">{t("unpricedNote", { count: summary.unpriced })}</p>
        )}
      </div>
      <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:min-h-0 lg:flex-1 lg:auto-rows-min lg:grid-cols-5 lg:overflow-y-auto lg:overscroll-contain lg:pr-1 xl:grid-cols-6">
        {pool.pieces.map((piece, at) => {
          const owned = log.owned.includes(piece.key);
          return (
            <PieceTile
              key={piece.key}
              owned={owned}
              hidden={longer && !expanded && at >= COLLAPSED_PIECES}
              onToggle={() =>
                changeLog(pool.id, (current) => ({ ...current, owned: toggleKey(current.owned, piece.key) }))
              }
              name={pieceName(piece.name, piece.amount)}
              icon={piece.icon}
              rate={
                piece.dropRate === undefined ? null : (
                  <>
                    {formatRate(piece.dropRate)}
                    <RateMark derived={piece.rateStatus === "derived"} />
                  </>
                )
              }
              detail={
                piece.duplicate === undefined
                  ? piece.quality
                  : t("pieceDetail", { quality: piece.quality, amount: format.number(piece.duplicate) })
              }
              aside={
                owned ? (
                  t("owned")
                ) : piece.price === undefined ? (
                  <UnknownSlip>{t("noPrice")}</UnknownSlip>
                ) : (
                  amount(piece.price)
                )
              }
            />
          );
        })}
      </ul>
      {longer && (
        <Button variant="secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="self-start sm:hidden">
          {expanded ? t("showFewerPieces") : t("showAllPieces", { count: pool.pieces.length })}
        </Button>
      )}
      {extras.length > 0 && (
        <p className="text-small">
          {t("alsoAtExchange", {
            items: extras.map((item) => `${pieceName(item.name, item.amount)} (${amount(item.price)})`).join("; "),
          })}
        </p>
      )}
      {openLink}
    </section>
  );
}

export function StarseaCallTracker({
  pools,
  costs,
  banners,
  picks,
  info,
}: {
  pools: CallPool[];
  costs: CallCosts;
  banners: Banner[];
  picks: PoolPick[];
  info: ReactNode;
}) {
  const t = useTranslations("starseaCall");
  const format = useSiteFormatter();
  const uid = useId();
  const tracker = useTracker();
  const saved = usePoolPref();
  const { value: choice, change } = useAddressState<string>(readPoolChoice, writePoolChoice);

  const pickOf = (id: string) => picks.find((pick) => pick.poolId === id);
  const matching = (key: string) =>
    key ? pools.find((candidate) => candidate.id === key || pickOf(candidate.id)?.slug === key) : undefined;
  const pool = matching(choice) ?? matching(saved) ?? pools[0];

  useEffect(() => {
    const hash = window.location.hash;
    const old = /^#(?:pool|exchange)-(\d+)$/.exec(hash);
    const target = old ? pools.find((candidate) => candidate.id === old[1]) : undefined;
    if (target) {
      change(() => pickOf(target.id)?.slug ?? target.id);
      document.getElementById("tracker")?.scrollIntoView();
    } else if (hash.startsWith("#banners-")) {
      document.getElementById("pools")?.scrollIntoView();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!pool) return <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("unavailable")}</p>;

  const pick = pickOf(pool.id);
  const log = tracker.pools[pool.id] ?? EMPTY_LOG;
  const whistle = costs[pool.whistle];
  const whistleName = whistle.name ?? t(`whistles.${pool.whistle}`);
  const sprout = costs.sprout ?? t("sprout");
  const left = untilGuarantee(log.since);
  const select = (slug: string) => {
    change(() => slug);
    savePoolPref(slug);
  };
  const openLink = pick ? (
    <p className="text-small">
      <Link href={`/starsea-call/${pick.slug}`} className="link inline-flex min-h-11 items-center font-extrabold">
        {t("openPool", { pool: pool.name })}
      </Link>
    </p>
  ) : null;

  return (
    <div className="flex flex-col gap-6">
      <section id="pools" aria-labelledby={`${uid}-which`} className="flex scroll-mt-26 flex-col gap-2">
        <h2 id={`${uid}-which`} className="font-display text-lead font-extrabold">
          {t("question")}
        </h2>
        <StarseaCallPicker
          picks={picks}
          pools={pools}
          chosen={pool.id}
          calls={(id) => tracker.pools[id]?.calls ?? 0}
          onPick={select}
        />
      </section>

      <div className={cn("grid gap-4 lg:grid-cols-[5fr_7fr] lg:gap-6", pool.kind === "payout" && "lg:items-start")}>
        <section id="tracker" className="panel flex min-w-0 scroll-mt-26 flex-col gap-3" aria-labelledby={`${uid}-pool`}>
          <div className="flex flex-col gap-1">
            <div className="flex min-h-11 items-start justify-between gap-3">
              <h2 id={`${uid}-pool`} className="font-display text-heading font-extrabold">
                {pool.name}
              </h2>
              <InfoDialog label={t("poolsInfo")} plainFallback="noscript">
                {info}
              </InfoDialog>
            </div>
            <p className="text-small text-muted">
              {pool.kind === "direct" ? t("kinds.direct") : t("kinds.payout", { currency: pool.currency })}
              {" · "}
              {t("costEach", { whistle: whistleName })}
            </p>
            <PoolEnd banner={pick?.end ?? poolBanner(pool, banners)} />
          </div>

          <div aria-live="polite">
            <p className="font-display text-title leading-none font-extrabold tabular-nums">
              {format.number(log.calls)}
            </p>
            <p className="text-small text-muted">{t("callsMade", { count: log.calls })}</p>
          </div>

          <div className="flex gap-2">
            {STEPS.map((step) => (
              <button
                key={step}
                type="button"
                disabled={log.calls >= MAX_CALLS}
                aria-label={t("addLabel", { count: step })}
                onClick={() => changeLog(pool.id, (current) => addCalls(current, step))}
                className={cn(buttonClasses(), "min-h-14 flex-1 text-heading tabular-nums sm:min-h-14")}
              >
                +{step}
              </button>
            ))}
            <button
              type="button"
              disabled={log.past.length === 0}
              onClick={() => changeLog(pool.id, undoCalls)}
              className={cn(buttonClasses({ variant: "secondary" }), "min-h-14 sm:min-h-14")}
            >
              <Undo2 aria-hidden className="size-4" strokeWidth={2.6} />
              {t("undo")}
            </button>
          </div>

          <RuledList>
            <RuledRow label={t("spent", { whistle: whistleName })}>{format.number(log.calls)}</RuledRow>
            <RuledRow label={t("worth")}>
              {whistle.sprouts === null ? (
                <UnknownSlip />
              ) : (
                t("amount", { amount: format.number(log.calls * whistle.sprouts), currency: sprout })
              )}
            </RuledRow>
          </RuledList>
          {whistle.sprouts !== null && (
            <p className="text-fine text-muted">
              {t("worthNote", {
                whistle: whistleName,
                price: t("amount", { amount: format.number(whistle.sprouts), currency: sprout }),
              })}
            </p>
          )}

          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <h3 className="font-display text-lead font-extrabold">{t("guarantee")}</h3>
            {pool.guarantee === null ? (
              <p className="rounded-ctl bg-note px-3 py-2 text-small font-bold">{t("noGuarantee")}</p>
            ) : (
              <>
                <p className="text-small">
                  {t(`guarantees.${pool.guarantee}`, {
                    calls: GUARANTEE_CALLS,
                    amount: GUARANTEED_PAYOUT,
                    currency: pool.currency,
                  })}
                </p>
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 font-bold">{t("since")}</span>
                  <span className="inline-flex flex-none items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={t("sinceLess")}
                      disabled={log.since <= 0}
                      onClick={() => changeLog(pool.id, (current) => setSince(current, current.since - 1))}
                      className={roundButtonClasses()}
                    >
                      <Minus aria-hidden className="size-4" strokeWidth={3} />
                    </button>
                    <output
                      aria-live="polite"
                      className="w-9 text-center font-display text-heading font-extrabold tabular-nums"
                    >
                      {log.since}
                    </output>
                    <button
                      type="button"
                      aria-label={t("sinceMore")}
                      disabled={log.since >= GUARANTEE_CALLS - 1}
                      onClick={() => changeLog(pool.id, (current) => setSince(current, current.since + 1))}
                      className={roundButtonClasses()}
                    >
                      <Plus aria-hidden className="size-4" strokeWidth={3} />
                    </button>
                  </span>
                </div>
                <p
                  aria-live="polite"
                  className="rounded-ctl bg-tag-notice px-3 py-2 font-bold text-tag-notice-ink"
                >
                  {t("within", { count: left })}
                </p>
                <Button
                  variant="secondary"
                  disabled={log.since === 0}
                  onClick={() => changeLog(pool.id, (current) => setSince(current, 0))}
                  className="self-start"
                >
                  {t("gotIt")}
                </Button>
                <p className="text-fine text-muted">{t("counterNote", { calls: GUARANTEE_CALLS })}</p>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p className="text-fine text-muted">{t("private")}</p>
            <button
              type="button"
              disabled={log.calls === 0 && log.since === 0}
              onClick={() => changeLog(pool.id, clearCalls)}
              className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "max-lg:min-h-11! min-h-10")}
            >
              {t("clearCalls")}
            </button>
          </div>
        </section>

        {pool.kind === "payout" ? (
          <PayoutPlanner
            key={pool.id}
            pool={pool}
            log={log}
            held={tracker.held[pool.currencyKey] ?? 0}
            sproutsEach={whistle.sprouts}
            sprout={sprout}
            openLink={openLink}
          />
        ) : (
          <Collection key={pool.id} pool={pool} log={log} openLink={openLink} />
        )}
      </div>
      <OddsPanel key={pool.id} pool={pool} />
    </div>
  );
}
