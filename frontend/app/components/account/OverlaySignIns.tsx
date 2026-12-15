"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/app/components/ui";
import { editorApi } from "@/lib/editor-api";

export function OverlaySignIns() {
  const t = useTranslations("account.overlay");
  const [active, setActive] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);

  useEffect(() => {
    let current = true;
    editorApi
      .overlayTokens()
      .then((found) => {
        if (current) setActive(found.active);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  if (active === null) return null;

  const revoke = async () => {
    setBusy(true);
    setProblem(false);
    try {
      await editorApi.revokeOverlayTokens();
      setActive(0);
    } catch {
      setProblem(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex max-w-measure flex-col items-start gap-2.5">
      <h2>{t("title")}</h2>
      <p>{t("lead")}</p>
      <p className="font-bold">{t("count", { count: active })}</p>
      {active > 0 && (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void revoke()}
        >
          {t("revoke")}
        </Button>
      )}
      {problem && (
        <p role="alert" className="font-bold text-danger">
          {t("failed")}
        </p>
      )}
    </section>
  );
}
