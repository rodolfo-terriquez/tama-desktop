import { useI18n } from "@/i18n";
import { OPENROUTER_PRESETS } from "@/services/claude";

export function OpenRouterPresets({ model, onChange }: {
  model: string;
  onChange: (id: string) => void;
}) {
  const { t } = useI18n();
  const preset = OPENROUTER_PRESETS.find(item => item.id === model.trim());
  return (
    <select
      aria-label={t("api.modelPreset")}
      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring"
      value={preset?.id ?? ""}
      onChange={event => onChange(event.target.value)}
    >
      <option value="" disabled>{t("api.modelPreset")}</option>
      {OPENROUTER_PRESETS.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}{id.endsWith(":free") ? t("api.freeRoute") : ""}
        </option>
      ))}
    </select>
  );
}
