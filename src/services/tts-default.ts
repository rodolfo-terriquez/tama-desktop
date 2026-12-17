export type TTSEngineType = "voicevox" | "sbv2" | "irodori";

export function savedEngine(value: string | null): TTSEngineType | null {
  return value === "voicevox" || value === "sbv2" || value === "irodori" ? value : null;
}

// Resolve before mounting components that read their initial engine synchronously.
// The automatic result is session-only. Only a user selection pins an engine.
export async function initialEngine(
  saved: string | null,
  available: () => Promise<boolean>,
  timeoutMs = 2000,
): Promise<TTSEngineType> {
  const chosen = savedEngine(saved);
  if (chosen) return chosen;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    return await Promise.race([available(), timeout]) ? "irodori" : "voicevox";
  } catch {
    return "voicevox";
  } finally {
    clearTimeout(timer);
  }
}
