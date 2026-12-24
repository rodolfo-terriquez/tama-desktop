export type TTSEngineType = "voicevox" | "sbv2" | "irodori" | "chibi";

export function savedEngine(value: string | null): TTSEngineType | null {
  return value === "voicevox" || value === "sbv2" || value === "irodori" || value === "chibi" ? value : null;
}

// Older profiles may have only a per-engine voice saved. A pinned engine
// always wins. A fresh profile needs no discovery, download or preference write.
export function initialEngine(
  saved: string | null,
  voiceFor: (engine: TTSEngineType) => string | null,
): TTSEngineType {
  const chosen = savedEngine(saved);
  if (chosen) return chosen;
  for (const engine of ["chibi", "irodori", "sbv2", "voicevox"] as const) {
    if (voiceFor(engine)) return engine;
  }
  return "chibi";
}
