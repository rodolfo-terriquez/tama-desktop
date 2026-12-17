import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n";
import { hasSavedSpeechChoice } from "@/services/tts";
import { cancelIrodoriInstall, installIrodori, selectLocalFolder, useIrodoriInstall } from "@/services/irodori-install";

const dismissedKey = "tama_irodori_offer_dismissed";

export function IrodoriSetup({ home = false }: { home?: boolean }) {
  const { t } = useI18n();
  const { available, supported, progress, choosing, cancelling, error, cancelled } = useIrodoriInstall();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(dismissedKey) === "1");
  const [showResult, setShowResult] = useState(false);
  useEffect(() => {
    if (!home) return;
    if (progress) {
      setShowResult(true);
      return;
    }
    if (available && showResult) {
      const timer = window.setTimeout(() => setShowResult(false), 5000);
      return () => window.clearTimeout(timer);
    }
  }, [available, home, progress, showResult]);
  if (home && showResult && available) {
    return <p role="status" className="text-sm font-medium">{t("irodori.ready")}</p>;
  }
  if (available === undefined) return null;
  if (home && !progress && (available || !supported || dismissed || hasSavedSpeechChoice())) return null;
  const percent = progress && progress.total > 0
    ? Math.min(100, Math.floor(100 * progress.received / progress.total))
    : undefined;
  const downloading = progress?.phase === "runtime" || progress?.phase === "model";
  return (
    <div className={home ? "rounded-xl border bg-card px-4 py-3 shadow-sm space-y-2" : "space-y-2"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
            Irodori
            {supported && !available && <Badge variant="accent">{t("common.recommended")}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">{t("settings.irodoriInfo")}</p>
          {!available && supported && !progress && (
            <p className="text-xs text-muted-foreground">{t("irodori.size")}</p>
          )}
        </div>
        {progress ? (
          <Button
            variant="outline"
            disabled={cancelling || (progress.phase === "runtime" && !progress.total)}
            onClick={cancelIrodoriInstall}
          >
            {t(cancelling ? "irodori.cancelling" : "common.cancel")}
          </Button>
        ) : available || !supported ? (
          <Button variant="outline" disabled={choosing} onClick={selectLocalFolder}>{t("settings.irodoriFolder")}</Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            {home && <Button variant="ghost" onClick={() => {
              localStorage.setItem(dismissedKey, "1");
              setDismissed(true);
            }}>{t("irodori.later")}</Button>}
            <Button onClick={installIrodori} disabled={choosing}>
              <Download className="size-4" />{t("irodori.install")}
            </Button>
          </div>
        )}
      </div>
      {progress && (
        <div className="space-y-1.5 text-sm">
          <div className="flex justify-between gap-2">
            <span role="status">{t(`irodori.${progress.phase}`)}</span>
            {downloading && percent !== undefined && <span className="tabular-nums">{percent}%</span>}
          </div>
          {downloading && percent !== undefined && (
            <Progress value={percent} role="progressbar" aria-label={t(`irodori.${progress.phase}`)} aria-valuenow={percent} />
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive break-words">{t("irodori.failed")} {error}</p>}
      {cancelled && <p role="status" className="text-sm text-muted-foreground">{t("irodori.cancelled")}</p>}
      {!available && !progress && supported && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">{t(home ? "irodori.sources" : "irodori.details")}</summary>
          <div className="pt-2 space-y-2">
            <p>
              <a className="underline" href="https://github.com/nyosegawa/speech.cpp" target="_blank" rel="noopener noreferrer">speech.cpp (GitHub)</a>
              {" · "}
              <a className="underline" href="https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF" target="_blank" rel="noopener noreferrer">Irodori v5 (Hugging Face)</a>
            </p>
            <p>{t("irodori.terms")}</p>
            {!home && <>
              <p className="break-words">{t("settings.irodoriMissing")}</p>
              <Button size="sm" variant="outline" disabled={choosing} onClick={selectLocalFolder}>{t("settings.irodoriFolder")}</Button>
            </>}
          </div>
        </details>
      )}
      {!supported && !available && <p className="text-sm text-muted-foreground break-words">{t("settings.irodoriMissing")}</p>}
    </div>
  );
}
