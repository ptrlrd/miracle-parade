"use client";

import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button, buttonClasses, IconTile, LeafHeading, Markdown, Select, Tag, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { LOCALES } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";
import { editorApi, type EditBody, type EditorEntity, type Me, type Revision } from "@/lib/editor-api";
import { useCommunitySections } from "@/app/components/shell/community-sections";
import {
  isSectionName,
  SECTION_NAME_MAX,
  sectionNamed,
  tidySectionName,
} from "@/lib/community";
import { entityHref, type PageKind } from "@/lib/entity-links";
import { artSource } from "@/lib/placeholder-art";
import {
  GALAXIES,
  PRONOUNS,
  type EntityKind,
  type Field,
  type Visibility,
} from "@/types/game-data";
import { ContributeFrame } from "./ContributeFrame";
import { EntryId } from "./NamingQueue";
import { EntryLinks, useEntry } from "./Revisions";
import { LocaleFields, Notice, textareaClasses, useEntryName, useErrorText } from "./shared";

type Control =
  | { type: "int"; max: number }
  | { type: "rarity" }
  | { type: "bool" }
  | { type: "text" }
  | { type: "pronouns" }
  | { type: "galaxy" }
  | { type: "birthday" }
  | { type: "size" }
  | { type: "guideCategory" }
  | { type: "localized" };

type FieldKey = keyof Messages["editor"]["fields"];

interface Fact {
  field: FieldKey;
  control: Control;
}

const PRICE: Control = { type: "int", max: 1_000_000_000 };
const UNLOCK: Fact = { field: "unlock", control: { type: "localized" } };

const GUIDE_CATEGORIES = [
  "basics",
  "collecting",
  "money",
  "neighbors",
  "decorating",
  "events",
  "other",
] as const;

const MAX_BODY = 100_000;

function isGuide(entry: { kind: string }): boolean {
  return entry.kind === "guide" || entry.kind === "page";
}

const FACTS: Record<PageKind, Fact[]> = {
  guide: [{ field: "category", control: { type: "guideCategory" } }],
  page: [],
  neighbor: [
    { field: "pronouns", control: { type: "pronouns" } },
    { field: "galaxy", control: { type: "galaxy" } },
    { field: "birthday", control: { type: "birthday" } },
    UNLOCK,
  ],
  critter: [
    { field: "rarity", control: { type: "rarity" } },
    { field: "sellPrice", control: PRICE },
  ],
  crop: [
    { field: "growthDays", control: { type: "int", max: 10_000 } },
    { field: "regrows", control: { type: "bool" } },
    { field: "seedPrice", control: PRICE },
    { field: "sellPrice", control: PRICE },
  ],
  forage: [{ field: "sellPrice", control: PRICE }],
  furniture: [
    { field: "setTheme", control: { type: "text" } },
    { field: "size", control: { type: "size" } },
    { field: "buyPrice", control: PRICE },
    { field: "sellPrice", control: PRICE },
  ],
  clothing: [{ field: "sellPrice", control: PRICE }],
  recipe: [UNLOCK],
  planetoid: [UNLOCK],
  currency: [],
  shop: [],
  banner: [],
  "furniture-set": [],
  "outfit-set": [],
  item: [
    { field: "buyPrice", control: PRICE },
    { field: "sellPrice", control: PRICE },
  ],
  islet: [UNLOCK],
};

type Parts = Record<string, string>;

function partsOf(control: Control): string[] {
  switch (control.type) {
    case "birthday":
      return ["month", "day"];
    case "size":
      return ["w", "h"];
    case "localized":
      return [...LOCALES];
    default:
      return [""];
  }
}

function toParts(control: Control, value: unknown): Parts {
  const parts: Parts = {};
  for (const part of partsOf(control)) {
    const raw = part === "" ? value : (value as Record<string, unknown> | null | undefined)?.[part];
    parts[part] = raw === null || raw === undefined ? "" : String(raw);
  }
  return parts;
}

const INVALID = Symbol("invalid");

function fromParts(control: Control, parts: Parts): unknown {
  const names = partsOf(control);
  const texts = names.map((name) => (parts[name] ?? "").trim());
  if (texts.every((text) => text === "")) return null;
  const whole = (text: string) => (/^\d+$/.test(text) ? Number(text) : INVALID);
  switch (control.type) {
    case "int":
    case "rarity":
      return whole(texts[0]);
    case "bool":
      return texts[0] === "true";
    case "text":
    case "pronouns":
    case "galaxy":
    case "guideCategory":
      return texts[0];
    case "birthday":
    case "size": {
      const numbers = texts.map(whole);
      if (numbers.includes(INVALID)) return INVALID;
      return Object.fromEntries(names.map((name, index) => [name, numbers[index]]));
    }
    case "localized":
      return Object.fromEntries(
        names.map((name, index) => [name, texts[index]] as const).filter(([, text]) => text),
      );
  }
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) =>
    same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

const TEXTS = ["name", "description", "notes"] as const;
type TextField = (typeof TEXTS)[number];

interface Draft {
  texts: Record<TextField, Record<string, string>>;
  facts: Record<string, Parts>;
  comment: string;
}

function factOf(entry: EditorEntity, field: string): Field<unknown> {
  return (entry as unknown as Record<string, Field<unknown>>)[field] ?? { value: null };
}

function draftOf(entry: EditorEntity): Draft {
  return {
    texts: Object.fromEntries(
      TEXTS.map((field) => [
        field,
        Object.fromEntries(LOCALES.map((locale) => [locale, entry[field]?.[locale] ?? ""])),
      ]),
    ) as Draft["texts"],
    facts: Object.fromEntries(
      FACTS[entry.kind].map(({ field, control }) => [
        field,
        toParts(control, factOf(entry, field).value),
      ]),
    ),
    comment: "",
  };
}

function bodyOf(entry: EditorEntity, draft: Draft): { body: EditBody; invalid: string[] } {
  const body: EditBody = {};
  const invalid: string[] = [];
  for (const field of TEXTS) {
    for (const locale of LOCALES) {
      const text = draft.texts[field][locale].trim();
      if (text !== (entry[field]?.[locale] ?? "")) {
        (body[field] ??= {})[locale] = text || null;
      }
    }
  }
  for (const { field, control } of FACTS[entry.kind]) {
    const value = fromParts(control, draft.facts[field]);
    if (value === INVALID) {
      invalid.push(field);
      continue;
    }
    const fact = factOf(entry, field);
    const wanted = value === null || same(value, fact.game) ? null : value;
    if (!same(wanted, fact.override ?? null)) (body.override ??= {})[field] = wanted;
  }
  return { body, invalid };
}

function Labeled({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-fine font-extrabold ${className ?? ""}`}>
      {label}
      {children}
    </label>
  );
}

function FactInput({
  fact,
  parts,
  onChange,
}: {
  fact: Fact;
  parts: Parts;
  onChange: (parts: Parts) => void;
}) {
  const t = useTranslations();
  const { control } = fact;
  const set = (part: string, text: string) => onChange({ ...parts, [part]: text });
  const number = (part: string, label: string) => (
    <TextInput
      aria-label={label}
      inputMode="numeric"
      pattern="\d*"
      value={parts[part]}
      onChange={(event) => set(part, event.target.value)}
      className="max-w-36"
    />
  );
  const label = t(`editor.fields.${fact.field}`);
  switch (control.type) {
    case "int":
      return number("", label);
    case "text":
      return (
        <TextInput
          aria-label={label}
          value={parts[""]}
          onChange={(event) => set("", event.target.value)}
          maxLength={200}
        />
      );
    case "rarity":
      return (
        <Select aria-label={label} value={parts[""]} onChange={(event) => set("", event.target.value)}>
          <option value="">{t("common.unknown")}</option>
          {[1, 2, 3, 4, 5].map((stars) => (
            <option key={stars} value={stars}>
              {"★".repeat(stars)}
            </option>
          ))}
        </Select>
      );
    case "bool":
      return (
        <Select aria-label={label} value={parts[""]} onChange={(event) => set("", event.target.value)}>
          <option value="">{t("common.unknown")}</option>
          <option value="true">{t("common.yes")}</option>
          <option value="false">{t("common.no")}</option>
        </Select>
      );
    case "pronouns":
      return (
        <Select aria-label={label} value={parts[""]} onChange={(event) => set("", event.target.value)}>
          <option value="">{t("common.unknown")}</option>
          {PRONOUNS.map((value) => (
            <option key={value} value={value}>
              {t(`pronouns.${value}`)}
            </option>
          ))}
        </Select>
      );
    case "galaxy":
      return (
        <Select aria-label={label} value={parts[""]} onChange={(event) => set("", event.target.value)}>
          <option value="">{t("common.unknown")}</option>
          {GALAXIES.map((value) => (
            <option key={value} value={value}>
              {t(`galaxy.${value}`)}
            </option>
          ))}
        </Select>
      );
    case "guideCategory":
      return (
        <Select aria-label={label} value={parts[""]} onChange={(event) => set("", event.target.value)}>
          <option value="">{t("common.unknown")}</option>
          {GUIDE_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {t(`guides.category.${value}`)}
            </option>
          ))}
        </Select>
      );
    case "birthday":
      return (
        <span className="flex flex-wrap items-center gap-2">
          {number("month", t("editor.form.month"))}
          <span aria-hidden>/</span>
          {number("day", t("editor.form.day"))}
          <span className="text-fine font-bold text-muted">{t("editor.form.monthDay")}</span>
        </span>
      );
    case "size":
      return (
        <span className="flex flex-wrap items-center gap-2">
          {number("w", t("editor.form.width"))}
          <span aria-hidden>×</span>
          {number("h", t("editor.form.depth"))}
          <span className="text-fine font-bold text-muted">{t("detail.tiles")}</span>
        </span>
      );
    case "localized":
      return (
        <div>
          <LocaleFields filled={(locale) => !!parts[locale]} className="flex flex-col gap-2">
            {(locale) => (
              <Labeled key={locale} label={t(`editor.languages.${locale}`)}>
                <TextInput
                  value={parts[locale]}
                  onChange={(event) => set(locale, event.target.value)}
                  maxLength={1000}
                />
              </Labeled>
            )}
          </LocaleFields>
        </div>
      );
  }
}

const CHOOSABLE: Visibility[] = ["public", "unnamed", "held"];

function ReleasePanel({ entry, onChanged }: { entry: EditorEntity; onChanged: () => void }) {
  const t = useTranslations("editor");
  const errorText = useErrorText();
  const options = CHOOSABLE.filter((state) => state !== entry.visibility);
  const [chosen, setTarget] = useState<Visibility>(options[0]);
  const target = options.includes(chosen) ? chosen : options[0];
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setDone(false);
    try {
      await editorApi.setVisibility(entry.id, target, comment.trim());
      setComment("");
      setDone(true);
      onChanged();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8">
      <LeafHeading title={t("release.title")} tone="starsea" variant="article" />
      <p className="max-w-measure">
        <b className="font-extrabold">{t(`visibility.${entry.visibility}`)}.</b>{" "}
        {t(`release.about.${entry.visibility}`)}
      </p>
      {entry.visibility !== "dormant" && (
        <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2.5">
          <Labeled label={t("release.moveTo")}>
            <Select value={target} onChange={(event) => setTarget(event.target.value as Visibility)}>
              {options.map((state) => (
                <option key={state} value={state}>
                  {t(`visibility.${state}`)}
                </option>
              ))}
            </Select>
          </Labeled>
          <Labeled label={t("release.reason")} className="min-w-52 flex-1">
            <TextInput
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={1000}
            />
          </Labeled>
          <Button type="submit" variant="secondary" disabled={busy}>
            {t("release.apply")}
          </Button>
        </form>
      )}
      {done && <Notice tone="done" className="mt-3">{t("release.done")}</Notice>}
      {error && <Notice tone="error" className="mt-3">{error}</Notice>}
    </section>
  );
}

function Form({
  entry,
  me,
  saved,
  onSaved,
  create,
}: {
  entry: EditorEntity;
  me: Me;
  saved: Revision | null;
  onSaved: (revision: Revision, key: string) => void;
  create?: (edit: EditBody) => Promise<{ key: string; revision: Revision }>;
}) {
  const t = useTranslations();
  const errorText = useErrorText();
  const commentId = useId();
  const [draft, setDraft] = useState<Draft>(() => draftOf(entry));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { body, invalid } = useMemo(() => bodyOf(entry, draft), [entry, draft]);
  const guide = isGuide(entry);
  const changed = Object.keys(body).length > 0 && (!create || !!draft.texts.name.eng.trim());
  const facts = FACTS[entry.kind];

  const setText = (field: TextField, locale: string, text: string) =>
    setDraft((d) => ({ ...d, texts: { ...d.texts, [field]: { ...d.texts[field], [locale]: text } } }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!changed || invalid.length > 0) return;
    setBusy(true);
    setError("");
    try {
      const edit = { ...body, comment: draft.comment.trim() };
      if (create) {
        const made = await create(edit);
        onSaved(made.revision, made.key);
      } else {
        onSaved(await editorApi.submitEdit(entry.id, edit), entry.id);
      }
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-8">
      <section>
        <LeafHeading
          title={guide ? t("editor.guide.titleField") : t("editor.form.namesTitle")}
          tone="neighbors"
          variant="article"
        />
        <p className="mb-3 max-w-measure text-small">
          {guide ? t("editor.guide.titleHelp") : t("editor.form.namesHelp")}
        </p>
        <LocaleFields
          filled={(locale) => !!entry.name?.[locale]}
          className="grid gap-3 sm:grid-cols-2"
        >
          {(locale) => (
            <Labeled
              key={locale}
              label={
                guide
                  ? t(`editor.languages.${locale}`)
                  : t("editor.nameIn", { language: t(`editor.languages.${locale}`) })
              }
            >
              <TextInput
                value={draft.texts.name[locale]}
                onChange={(event) => setText("name", locale, event.target.value)}
                maxLength={200}
                autoComplete="off"
              />
            </Labeled>
          )}
        </LocaleFields>
      </section>

      {(["description", "notes"] as const).map((field) => (
        <section key={field}>
          <LeafHeading
            title={guide ? t(`editor.guide.${field}Field`) : t(`editor.fields.${field}`)}
            tone={field === "description" ? "gallery" : "recipes"}
            variant="article"
          />
          <p className="mb-3 max-w-measure text-small">
            {guide ? t(`editor.guide.${field}Help`) : t(`editor.form.${field}Help`)}
          </p>
          <LocaleFields
            filled={(locale) => !!entry[field]?.[locale]}
            className="grid gap-3 lg:grid-cols-2"
          >
            {(locale) => (
              <Labeled key={locale} label={t(`editor.languages.${locale}`)}>
                <textarea
                  value={draft.texts[field][locale]}
                  onChange={(event) => setText(field, locale, event.target.value)}
                  rows={field === "description" ? 3 : guide ? 22 : 6}
                  maxLength={field === "notes" ? MAX_BODY : 4000}
                  className={`${textareaClasses} ${field === "notes" ? "font-mono text-small" : ""}`}
                />
                {field === "notes" && draft.texts.notes[locale].trim() && (
                  <details className="mt-1 font-normal">
                    <summary className="cursor-pointer text-fine font-extrabold">
                      {t("editor.guide.preview")}
                    </summary>
                    <div className="mt-2 rounded-ctl border-2 border-line bg-paper p-3 text-base">
                      <Markdown>{draft.texts.notes[locale]}</Markdown>
                    </div>
                  </details>
                )}
              </Labeled>
            )}
          </LocaleFields>
        </section>
      ))}

      {facts.length > 0 && (
        <section>
          <LeafHeading
            title={guide ? t("editor.guide.detailsTitle") : t("editor.form.factsTitle")}
            tone="furniture"
            variant="article"
          />
          {!guide && <p className="mb-3 max-w-measure text-small">{t("editor.form.factsHelp")}</p>}
          <div className="overflow-x-auto rounded-ctl">
            <table className="wiki-table">
              <tbody>
                {facts.map((fact) => {
                  const current = factOf(entry, fact.field);
                  const bad = invalid.includes(fact.field);
                  return (
                    <tr key={fact.field}>
                      <th scope="row" className="w-1/4 min-w-28 bg-panel! align-top font-display font-extrabold">
                        {t(`editor.fields.${fact.field}`)}
                        {current.override !== undefined && (
                          <span className="mt-1 block w-fit rounded-full bg-tag-warning px-2 font-sans text-micro leading-[1.125rem] font-extrabold text-tag-warning-ink">
                            {t("editor.form.corrected")}
                          </span>
                        )}
                      </th>
                      <td className="min-w-60">
                        <FactInput
                          fact={fact}
                          parts={draft.facts[fact.field]}
                          onChange={(parts) =>
                            setDraft((d) => ({ ...d, facts: { ...d.facts, [fact.field]: parts } }))
                          }
                        />
                        {bad && (
                          <span className="mt-1.5 block text-fine font-bold text-tag-warning-ink">
                            {t("editor.form.invalid")}
                          </span>
                        )}
                        {!guide && current.game === undefined && (
                          <span className="mt-1.5 block text-fine text-muted">
                            {t("editor.form.notInFiles")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="panel flex flex-col gap-3">
        <label htmlFor={commentId} className="flex flex-col gap-1 text-fine font-extrabold">
          {t("editor.form.summary")}
          <TextInput
            id={commentId}
            value={draft.comment}
            onChange={(event) => setDraft((d) => ({ ...d, comment: event.target.value }))}
            maxLength={1000}
            placeholder={t("editor.form.summaryHint")}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || !changed || invalid.length > 0}>
            {me.permissions.publishDirectly ? t("editor.form.publish") : t("editor.form.send")}
          </Button>
          <span className="text-small text-muted">
            {!changed
              ? t("editor.form.noChanges")
              : me.permissions.publishDirectly
                ? t("editor.form.publishHint")
                : t("editor.form.sendHint")}
          </span>
        </div>
        {saved && !changed && (
          <Notice tone="done">
            {saved.status === "approved" ? t("editor.form.published") : t("editor.form.sent")}{" "}
            {saved.status === "approved" && saved.entity.visibility === "public" && saved.entity.slug ? (
              <Link
                href={entityHref({ ...saved.entity, slug: saved.entity.slug })}
                className="underline"
              >
                {t("editor.links.article")}
              </Link>
            ) : (
              saved.status !== "approved" && (
                <Link href="/contribute/mine" className="underline">
                  {t("editor.tabs.mine")}
                </Link>
              )
            )}
          </Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </section>
    </form>
  );
}

function sectionOf(entry: EditorEntity): string {
  const section = (entry as { section?: unknown }).section;
  return typeof section === "string" ? section : "";
}

function EditBody_({ me }: { me: Me }) {
  const t = useTranslations();
  const entryName = useEntryName();
  const { entry, error, stamp, reload } = useEntry(me);
  const [saved, setSaved] = useState<Revision | null>(null);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!entry) return <p className="text-muted">{t("editor.loading")}</p>;
  return (
    <>
      <header className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        <IconTile entity={artSource(entry)} size="lg" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="break-words">{entryName(entry.name)}</h2>
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-small">
            <Tag>{t(`kinds.${entry.kind}`)}</Tag>
            {sectionOf(entry) && (
              <Tag>{t("editor.add.inSection", { section: sectionOf(entry) })}</Tag>
            )}
            <Tag>{t(`editor.visibility.${entry.visibility}`)}</Tag>
            <EntryLinks entry={entry} current="edit" />
          </p>
          <p className="text-fine break-all text-muted">
            <EntryId entry={entry} />
          </p>
        </div>
      </header>
      {entry.pendingEdits > 0 && (
        <Notice className="mb-6">{t("editor.form.pending", { count: entry.pendingEdits })}</Notice>
      )}
      <Form
        key={stamp}
        entry={entry}
        me={me}
        saved={saved}
        onSaved={(revision) => {
          setSaved(revision);
          reload();
        }}
      />
      {me.permissions.review && (
        <ReleasePanel entry={entry} onChanged={reload} />
      )}
    </>
  );
}

function EditTitle() {
  const t = useTranslations("editor");
  return <>{t("form.title")}</>;
}

const NEW_GUIDE = {
  id: "",
  slug: "",
  kind: "guide",
  catalogNo: 0,
  name: {},
  description: {},
  visibility: "unnamed",
  category: { value: null },
  localeLocks: {},
  pendingEdits: 0,
} as unknown as EditorEntity;

function NewGuideBody({ me }: { me: Me }) {
  const t = useTranslations("editor");
  const [made, setMade] = useState<{ revision: Revision; key: string } | null>(null);
  if (made) {
    const { revision, key } = made;
    const live = revision.status === "approved" && revision.entity.slug;
    return (
      <div className="flex max-w-measure flex-col items-start gap-4">
        <Notice tone="done">{live ? t("guide.published") : t("guide.sent")}</Notice>
        <p className="flex flex-wrap gap-3">
          {live ? (
            <Link href={`/guides/${revision.entity.slug}`} className={buttonClasses()}>
              {t("guide.view")}
            </Link>
          ) : (
            <Link href="/contribute/mine" className={buttonClasses()}>
              {t("tabs.mine")}
            </Link>
          )}
          <Link
            href={`/contribute/edit?entry=${encodeURIComponent(key)}`}
            className={buttonClasses({ variant: "secondary" })}
          >
            {t("guide.keepEditing")}
          </Link>
        </p>
      </div>
    );
  }
  return (
    <>
      <p className="mb-6 max-w-measure">{t("guide.intro")}</p>
      <Form
        entry={NEW_GUIDE}
        me={me}
        saved={null}
        create={(edit) => editorApi.createGuide(edit)}
        onSaved={(revision, key) => setMade({ revision, key })}
      />
    </>
  );
}

function NewGuideTitle() {
  const t = useTranslations("editor");
  return <>{t("guide.newTitle")}</>;
}

export function NewGuideForm() {
  return (
    <ContributeFrame tab="guide" title={<NewGuideTitle />}>
      {(me) => <NewGuideBody me={me} />}
    </ContributeFrame>
  );
}

const GAME_KINDS = [
  "neighbor",
  "critter",
  "crop",
  "forage",
  "furniture",
  "clothing",
  "recipe",
  "planetoid",
  "currency",
  "shop",
  "banner",
  "furniture-set",
  "outfit-set",
  "item",
  "islet",
] as const satisfies readonly EntityKind[];

const COMMUNITY_PAGE = "page";
const NEW_SECTION = "+";
type NewKind = EntityKind | typeof COMMUNITY_PAGE;

function blankEntry(kind: NewKind): EditorEntity {
  return {
    id: "",
    slug: "",
    kind,
    catalogNo: 0,
    name: {},
    description: {},
    visibility: "unnamed",
    localeLocks: {},
    pendingEdits: 0,
  } as unknown as EditorEntity;
}

function NewEntryBody({ me }: { me: Me }) {
  const t = useTranslations();
  const [kind, setKind] = useState<NewKind>("critter");
  const [category, setCategory] = useState("");
  const sections = useCommunitySections();
  const [pickedSection, setPickedSection] = useState("");
  const [typedSection, setTypedSection] = useState("");
  const [made, setMade] = useState<{ revision: Revision; key: string } | null>(null);
  if (made) {
    const { revision, key } = made;
    const live = revision.status === "approved" && revision.entity.slug;
    return (
      <div className="flex max-w-measure flex-col items-start gap-4">
        <Notice tone="done">{live ? t("editor.add.published") : t("editor.add.sent")}</Notice>
        <p className="flex flex-wrap gap-3">
          {live ? (
            <Link
              href={entityHref({ ...revision.entity, slug: revision.entity.slug! })}
              className={buttonClasses()}
            >
              {t("editor.links.article")}
            </Link>
          ) : (
            <Link href="/contribute/mine" className={buttonClasses()}>
              {t("editor.tabs.mine")}
            </Link>
          )}
          <Link
            href={`/contribute/edit?entry=${encodeURIComponent(key)}`}
            className={buttonClasses({ variant: "secondary" })}
          >
            {t("editor.guide.keepEditing")}
          </Link>
        </p>
      </div>
    );
  }
  const needsCategory = kind === "critter";
  const needsSection = kind === COMMUNITY_PAGE;
  const startsSection = needsSection && (sections.length === 0 || pickedSection === NEW_SECTION);
  const typedName = tidySectionName(typedSection);
  const sectionName = !needsSection
    ? ""
    : startsSection
      ? isSectionName(typedName)
        ? (sectionNamed(sections, typedName)?.name ?? typedName)
        : ""
      : (sections.find((section) => section.slug === pickedSection)?.name ?? "");
  const facts: Record<string, string> = needsSection
    ? { section: sectionName }
    : needsCategory && category
      ? { category }
      : {};
  return (
    <>
      <p className="mb-5 max-w-measure">{t("editor.add.intro")}</p>
      <div className="mb-8 flex flex-wrap gap-4">
        <Labeled label={t("editor.add.kind")}>
          <Select
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as NewKind);
              setCategory("");
            }}
          >
            {GAME_KINDS.map((value) => (
              <option key={value} value={value}>
                {t(`kinds.${value}`)}
              </option>
            ))}
            <option value={COMMUNITY_PAGE}>{t("editor.add.somethingElse")}</option>
          </Select>
        </Labeled>
        {needsSection && sections.length > 0 && (
          <Labeled label={t("editor.add.section")}>
            <Select value={pickedSection} onChange={(event) => setPickedSection(event.target.value)}>
              <option value="">{t("editor.add.choose")}</option>
              {sections.map((section) => (
                <option key={section.slug} value={section.slug}>
                  {section.name}
                </option>
              ))}
              <option value={NEW_SECTION}>{t("editor.add.newSection")}</option>
            </Select>
          </Labeled>
        )}
        {startsSection && (
          <Labeled label={t("editor.add.sectionName")} className="max-w-sm flex-1 basis-60">
            <TextInput
              value={typedSection}
              onChange={(event) => setTypedSection(event.target.value)}
              maxLength={SECTION_NAME_MAX}
              autoComplete="off"
            />
            <span className="font-normal text-muted">{t("editor.add.sectionHint")}</span>
          </Labeled>
        )}
        {needsCategory && (
          <Labeled label={t("editor.add.creatureType")}>
            <Select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{t("editor.add.choose")}</option>
              {(["fish", "bug", "critter"] as const).map((value) => (
                <option key={value} value={value}>
                  {t(`critterCategory.${value}`)}
                </option>
              ))}
            </Select>
          </Labeled>
        )}
      </div>
      {needsCategory && !category ? (
        <Notice>{t("editor.add.needsType")}</Notice>
      ) : needsSection && !sectionName ? (
        <Notice>{t("editor.add.needsSection")}</Notice>
      ) : (
        <Form
          key={kind}
          entry={blankEntry(kind)}
          me={me}
          saved={null}
          create={(edit) => editorApi.createEntry(kind, edit, facts)}
          onSaved={(revision, key) => setMade({ revision, key })}
        />
      )}
    </>
  );
}

function NewEntryTitle() {
  const t = useTranslations("editor");
  return <>{t("add.title")}</>;
}

export function NewEntryForm() {
  return (
    <ContributeFrame tab="new" title={<NewEntryTitle />}>
      {(me) => <NewEntryBody me={me} />}
    </ContributeFrame>
  );
}

export function EditForm() {
  return <ContributeFrame title={<EditTitle />}>{(me) => <EditBody_ me={me} />}</ContributeFrame>;
}
