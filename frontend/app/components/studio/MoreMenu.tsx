"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import {
  Bookmark,
  Focus,
  IdCard,
  ImageUp,
  Minus,
  Palette,
  Plus,
  Redo2,
  Rotate3d,
  ScanFace,
  Settings2,
  Shuffle,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { CameraPreset } from "@/app/components/model/character-scene";
import { useImportAvailable } from "@/app/components/ui/UidImport";
import { cn } from "@/lib/cn";
import { ActionPicker } from "./ActionPicker";
import { StudioDialog } from "./StudioDialog";
import { useStudio } from "./studio-context";
import { useHistorySteps } from "./StudioToolbar";
import { ICON, ICON_STROKE, useCompact } from "./studio-ui";

export interface StageView {
  preset: CameraPreset;
  autoRotate: boolean;
  canRotate: boolean;
  backdropName: string;
  onPreset: (preset: CameraPreset) => void;
  onAutoRotate: (on: boolean) => void;
  onReset: () => void;
  onZoom: (steps: number) => void;
  onBackdrop: () => void;
}

interface MoreProps {
  view: StageView;
  savedCount: number;
  unavailable: ReadonlySet<string>;
  onRandom: () => void;
  onClose: () => void;
}

function Row({
  icon: Icon,
  children,
  onClick,
  pressed,
  disabled,
}: {
  icon: LucideIcon;
  children: ReactNode;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-3 rounded-ctl px-3 py-1.5 text-left text-small font-extrabold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45",
        pressed ? "bg-pick text-pick-ink" : "text-ink hover:bg-raise",
      )}
    >
      <Icon aria-hidden className={cn(ICON, "flex-none")} strokeWidth={ICON_STROKE} />
      <span className="min-w-0 break-words">{children}</span>
    </button>
  );
}

export function MoreRows({ view, savedCount, unavailable, onRandom, onClose }: MoreProps) {
  const t = useTranslations("studio");
  const { index, state, send, openDialog, manifest, policy } = useStudio();
  const steps = useHistorySteps();
  const canImport = useImportAvailable();
  const close = view.preset === "close";
  return (
    <div className="flex flex-col gap-0.5">
      {policy.random && (
        <Row
          icon={Shuffle}
          disabled={manifest.sets.length < 2}
          onClick={() => {
            onRandom();
            onClose();
          }}
        >
          {t("toolbar.random")}
        </Row>
      )}
      <div className="lg:hidden">
        <Row icon={Redo2} disabled={!steps.canRedo} onClick={steps.redo}>
          {t("toolbar.redo")}
        </Row>
      </div>
      <Row icon={Bookmark} onClick={() => openDialog({ name: "saved" })}>
        {t("toolbar.saved", { count: savedCount })}
      </Row>
      {index && (
        <div className="flex min-h-11 items-center gap-3 px-3 py-1 text-small font-extrabold">
          <Sparkles aria-hidden className={cn(ICON, "flex-none")} strokeWidth={ICON_STROKE} />
          <span className="flex-none">{t("actions.label")}</span>
          <ActionPicker
            index={index}
            value={state.action}
            unavailable={unavailable}
            onChange={(id) => send({ type: "action", id })}
            className="flex-1"
          />
        </div>
      )}
      <Row icon={Palette} onClick={view.onBackdrop}>
        {t("view.backdrop", { name: view.backdropName })}
      </Row>
      <h3 className="mt-2 px-3 text-fine font-bold text-muted">{t("view.label")}</h3>
      <div role="group" aria-label={t("view.label")} className="grid grid-cols-2 gap-0.5">
        <Row icon={ScanFace} pressed={close} onClick={() => view.onPreset(close ? "full" : "close")}>
          {t("view.closeUp")}
        </Row>
        <Row icon={Focus} onClick={view.onReset}>
          {t("view.resetView")}
        </Row>
        <Row icon={Plus} onClick={() => view.onZoom(1)}>
          {t("view.zoomIn")}
        </Row>
        <Row icon={Minus} onClick={() => view.onZoom(-1)}>
          {t("view.zoomOut")}
        </Row>
        {view.canRotate && (
          <Row icon={Rotate3d} pressed={view.autoRotate} onClick={() => view.onAutoRotate(!view.autoRotate)}>
            {t("view.autoRotate")}
          </Row>
        )}
      </div>
      <div className="mt-2 flex flex-col gap-0.5 border-t border-line pt-2">
        <Row icon={Settings2} onClick={() => openDialog({ name: "settings", part: "quality" })}>
          {t("settings.quality")}
        </Row>
        {policy.appearance && (
          <Row icon={Settings2} onClick={() => openDialog({ name: "settings", part: "sets" })}>
            {t("settings.setFeatures")}
          </Row>
        )}
        {policy.imports && (
          <Row icon={ImageUp} onClick={() => openDialog({ name: "scan" })}>
            {t("toolbar.scan")}
          </Row>
        )}
        {policy.imports && canImport && (
          <Row icon={IdCard} onClick={() => openDialog({ name: "uid" })}>
            {t("toolbar.uid")}
          </Row>
        )}
      </div>
    </div>
  );
}

function MorePopover({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const t = useTranslations("studio");
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const closing = useRef(onClose);
  useEffect(() => {
    closing.current = onClose;
  });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    heading.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target) || opener?.contains(target)) return;
      closing.current();
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      const active = document.activeElement;
      if (!active || active === document.body || !active.isConnected) opener?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div
      ref={panel}
      role="dialog"
      aria-labelledby={id}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        closing.current();
      }}
      className="absolute top-16 right-3 z-20 flex max-h-[calc(100%-4.75rem)] w-80 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-tile border-2 border-line-strong bg-sheet text-ink shadow-pop"
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-panel py-1 pr-1 pl-4">
        <h2 ref={heading} id={id} tabIndex={-1} className="text-subhead">
          {t("toolbar.more")}
        </h2>
        <button
          type="button"
          aria-label={t("details.close")}
          onClick={() => closing.current()}
          className="inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl text-ink transition-colors duration-150 hover:bg-raise"
        >
          <X aria-hidden className="size-5" strokeWidth={2.5} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">{children}</div>
    </div>
  );
}

export function MoreMenu(props: MoreProps) {
  const t = useTranslations("studio");
  const compact = useCompact();
  const rows = <MoreRows {...props} />;
  if (!compact) return <MorePopover onClose={props.onClose}>{rows}</MorePopover>;
  return (
    <StudioDialog title={t("toolbar.more")} onClose={props.onClose} low>
      {rows}
    </StudioDialog>
  );
}
