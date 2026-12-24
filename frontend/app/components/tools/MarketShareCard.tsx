"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ClipboardCopy, Download, Link2 } from "lucide-react";
import { CardThemePicker } from "@/app/components/tools/CardThemePicker";
import { PassportPhoto } from "@/app/components/tools/PassportPhoto";
import type { PhotoRecipe } from "@/lib/passport-recipe";
import { buttonClasses, Segmented } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { createChoiceGuard, type ChoiceState } from "@/lib/choice-guard";
import { createLatestSaver, type LatestSaverState, type SaveOutcome } from "@/lib/latest-saver";
import { Link } from "@/i18n/navigation";
import type { CardThemeId } from "@/lib/share-card/card-themes";
import type { MarketCardFormat } from "@/lib/share-card/market";

type Done = "image" | "link" | null;
type Failed = "image" | "link" | null;

function canCopyImage(): boolean {
  return typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
}

export function MarketShareCard({
  name,
  cardPath,
  stamp,
  kind,
  photo,
  uid,
  shape,
  theme,
  onPhotoChange,
  recipe,
  heading = true,
  photoControls,
  dress,
  stage = false,
}: {
  name: string;
  cardPath: (format: MarketCardFormat) => string;
  stamp: string;
  kind: "passport" | "minimal";
  photo: string;
  onPhotoChange: (photo: string) => void;
  recipe?: PhotoRecipe | null;
  heading?: boolean;
  photoControls?: ReactNode;
  dress?: ReactNode;
  stage?: boolean;
  uid: { available: boolean; shown: boolean; missing?: string; onChange: (shown: boolean) => Promise<boolean> } | null;
  shape?: { value: MarketCardFormat; onChange: (shape: MarketCardFormat) => Promise<boolean> };
  theme?: { value: CardThemeId; onChange: (theme: CardThemeId) => Promise<SaveOutcome> };
}) {
  const t = useTranslations("marketBoard.card");
  const [chosen, setFormat] = useState<MarketCardFormat>("wide");
  const [choice, setChoice] = useState<ChoiceState<MarketCardFormat>>({ pending: null, failed: false });
  const [guard] = useState(() => createChoiceGuard<MarketCardFormat>(setChoice));
  const format: MarketCardFormat = kind === "minimal" ? "wide" : (choice.pending ?? shape?.value ?? chosen);
  const shapeFailed = choice.failed;
  const [themeChoice, setThemeChoice] = useState<LatestSaverState<CardThemeId>>({ shown: null, failed: false });
  const themeRef = useRef(theme);
  useEffect(() => {
    themeRef.current = theme;
  });
  const themeSaver = useRef<((next: CardThemeId) => void) | null>(null);

  function chooseTheme(next: CardThemeId) {
    themeSaver.current ??= createLatestSaver<CardThemeId>({
      saved: () => themeRef.current?.value ?? "classic",
      save: (value) => themeRef.current?.onChange(value) ?? Promise.resolve("failed"),
      notify: setThemeChoice,
    });
    themeSaver.current(next);
  }
  const [uidChoice, setUidChoice] = useState<LatestSaverState<boolean>>({ shown: null, failed: false });
  const uidRef = useRef(uid);
  useEffect(() => {
    uidRef.current = uid;
  });
  const uidSaver = useRef<((next: boolean) => void) | null>(null);
  const uidFailed = uidChoice.failed;
  const version = photo ? `-${encodeURIComponent(photo.split("/").pop() ?? "")}` : "";
  const path = `${cardPath(format)}?t=${encodeURIComponent(stamp)}${(uidChoice.shown ?? uid?.shown) ? "-uid" : ""}${version}${kind === "minimal" ? "-min" : ""}`;
  const [done, setDone] = useState<Done>(null);
  const [failed, setFailed] = useState<Failed>(null);
  const [broken, setBroken] = useState(false);
  const [abilities, setAbilities] = useState({ image: false });

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setAbilities({ image: canCopyImage() }));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), 2400);
    return () => window.clearTimeout(timer);
  }, [done]);

  function changeUid(shown: boolean) {
    uidSaver.current ??= createLatestSaver<boolean>({
      saved: () => uidRef.current?.shown ?? false,
      save: async (value) => ((await uidRef.current?.onChange(value)) ? "saved" : "failed"),
      notify: setUidChoice,
    });
    uidSaver.current(shown);
  }

  async function changeShape(next: MarketCardFormat) {
    setBroken(false);
    if (!shape) {
      setFormat(next);
      return;
    }
    await guard(next, shape.value, shape.onChange);
  }

  function copyImage() {
    const blob = fetch(path).then((response) => {
      if (!response.ok) throw new Error("card");
      return response.blob();
    });
    setFailed(null);
    void navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(
      () => setDone("image"),
      () => setFailed("image"),
    );
  }

  function copyLink() {
    setFailed(null);
    const url = `${window.location.origin}${path}`;
    if (!navigator.clipboard?.writeText) {
      setFailed("link");
      return;
    }
    void navigator.clipboard.writeText(url).then(
      () => setDone("link"),
      () => setFailed("link"),
    );
  }

  const status = done === "image" ? t("copied") : done === "link" ? t("linkCopied") : "";
  const problem = failed === "image" ? t("copyFailed") : failed === "link" ? t("linkFailed") : "";
  const button = cn(buttonClasses({ variant: "secondary", size: "sm" }), "min-h-11!");

  const top = (
    <>
      {heading && <p className="text-small font-bold">{t("title")}</p>}
      <p className="text-fine text-muted">{t("lead")}</p>
      {kind === "passport" && (
      <Segmented
        legend={t("formatLegend")}
        name={`${name}-format`}
        value={format}
        disabled={choice.pending !== null}
        onChange={(next) => void changeShape(next)}
        options={[
          { value: "wide", label: t("wide") },
          { value: "tall", label: t("tall") },
        ]}
      />
      )}
      {kind === "passport" && shape && (
        <>
          <p className="text-fine text-muted">{t("shapeHint")}</p>
          {shapeFailed && (
            <p role="alert" className="text-fine font-bold text-danger">
              {t("shapeFailed")}
            </p>
          )}
        </>
      )}
      {theme && (
        <>
          <CardThemePicker
            shown={themeChoice.shown ?? theme.value}
            onChange={(next) => {
              setBroken(false);
              chooseTheme(next);
            }}
          />
          {themeChoice.failed && (
            <p role="alert" className="text-fine font-bold text-danger">
              {t("shapeFailed")}
            </p>
          )}
        </>
      )}
    </>
  );
  const picture = (
      <div
        id="passport-card"
        className={cn(
          "relative w-full scroll-mt-24 overflow-hidden rounded-tile border border-line bg-panel",
          format === "wide" ? "aspect-[1200/630] max-w-[34rem]" : "aspect-[1080/1350] max-w-[22rem]",
        )}
      >
        {broken ? (
          <p role="status" className="grid size-full place-items-center px-4 text-center text-small font-bold text-muted">
            {t("failed")}
          </p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={path}
            alt={t("alt")}
            loading="lazy"
            onError={() => setBroken(true)}
            className="size-full object-contain"
          />
        )}
      </div>
  );
  const bottom = (
    <>
      {photoControls}
      {photoControls === undefined && uid !== null && (
        <PassportPhoto photo={photo} onChange={onPhotoChange} recipe={recipe} />
      )}
      {photoControls === undefined && uid === null && (
        <p className="text-fine text-muted">
          {t("signInLead")}{" "}
          <Link href="/tools/passport" className="link font-bold">
            {t("signInLink")}
          </Link>
        </p>
      )}
      {uid && (
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 items-center gap-2 text-small font-bold">
            <input
              type="checkbox"
              checked={uidChoice.shown ?? uid.shown}
              disabled={!uid.available && !uid.shown}
              onChange={(event) => changeUid(event.target.checked)}
              className="size-4 accent-[var(--action)]"
            />
            {t("showUid")}
          </label>
          <p className="text-fine text-muted">{uid.available ? t("showUidHint") : (uid.missing ?? t("uidMissing"))}</p>
          {uidFailed && (
            <p role="alert" className="text-fine font-bold text-danger">
              {t("uidFailed")}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {abilities.image && (
          <button type="button" onClick={copyImage} className={button}>
            {done === "image" ? (
              <Check aria-hidden className="size-4" strokeWidth={2.5} />
            ) : (
              <ClipboardCopy aria-hidden className="size-4" strokeWidth={2.5} />
            )}
            {t("copy")}
          </button>
        )}
        <a href={path} download={`planet-passport-${name.slice(0, 8)}${format === "tall" ? "-tall" : ""}.png`} className={button}>
          <Download aria-hidden className="size-4" strokeWidth={2.5} />
          {t("download")}
        </a>
        <button type="button" onClick={copyLink} className={button}>
          {done === "link" ? (
            <Check aria-hidden className="size-4" strokeWidth={2.5} />
          ) : (
            <Link2 aria-hidden className="size-4" strokeWidth={2.5} />
          )}
          {t("copyLink")}
        </button>
      </div>
      <p role="status" className="min-h-5 text-fine font-bold">
        {problem || status}
      </p>
    </>
  );

  if (stage) {
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        {picture}
        <div className="flex min-w-0 flex-col gap-2">
          {dress}
          {top}
          {bottom}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {top}
      {picture}
      {dress}
      {bottom}
    </div>
  );
}
